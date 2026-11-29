/**
 * Guards the raw-SQL constraints that Prisma's schema language can't express.
 * Applies every migration in order to an in-process Postgres (PGlite) and checks that
 * the constraints exist *after the latest migration* and still behave correctly.
 * If a future `prisma migrate dev` silently drops them, this test fails.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.join(__dirname, "..", "prisma", "migrations");

function migrationFiles(): { name: string; sql: string }[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((d) => statSync(path.join(MIGRATIONS_DIR, d)).isDirectory())
    .sort()
    .map((name) => ({ name, sql: readFileSync(path.join(MIGRATIONS_DIR, name, "migration.sql"), "utf8") }));
}

let pg: PGlite;

beforeAll(async () => {
  pg = new PGlite();
  for (const m of migrationFiles()) {
    try {
      await pg.exec(m.sql);
    } catch (err) {
      throw new Error(`Migration ${m.name} failed: ${(err as Error).message}`);
    }
  }
  // Minimal fixtures
  await pg.exec(`
    INSERT INTO "Workspace" (id, name, handle, slug, "updatedAt") VALUES ('w1', 'W', 'w', 'w', now());
    INSERT INTO "Lead" (id, "workspaceId", "businessName", "updatedAt") VALUES ('l1', 'w1', 'Acme Gym', now());
    INSERT INTO "Sequence" (id, "workspaceId", name, "updatedAt") VALUES ('s1', 'w1', 'A', now()), ('s2', 'w1', 'B', now());
  `);
}, 60_000);

afterAll(async () => {
  await pg?.close();
});

const enroll = (id: string, sequenceId: string, status: string) =>
  pg.query(
    `INSERT INTO "SequenceEnrollment" (id, "leadId", "sequenceId", status, "updatedAt")
     VALUES ($1, 'l1', $2, $3::"EnrollmentStatus", now())`,
    [id, sequenceId, status],
  );

describe("SequenceEnrollment one-active-per-lead partial unique index", () => {
  it("exists after the latest migration, as a UNIQUE partial index on leadId", async () => {
    const { rows } = await pg.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'SequenceEnrollment'
         AND indexname = 'SequenceEnrollment_one_active_per_lead'`,
    );
    expect(rows).toHaveLength(1);
    const def = rows[0]!.indexdef;
    expect(def).toMatch(/CREATE UNIQUE INDEX/);
    expect(def).toMatch(/\("leadId"\)/);
    expect(def).toMatch(/WHERE \(status = 'ACTIVE'/);
  });

  it("rejects a second ACTIVE enrollment for the same lead", async () => {
    await enroll("e1", "s1", "ACTIVE");
    await expect(enroll("e2", "s2", "ACTIVE")).rejects.toThrow(/SequenceEnrollment_one_active_per_lead/);
  });

  it("allows non-active enrollments alongside an active one", async () => {
    await expect(enroll("e3", "s2", "COMPLETED")).resolves.toBeDefined();
    await expect(enroll("e4", "s2", "STOPPED_REPLIED")).resolves.toBeDefined();
  });

  it("allows a new ACTIVE enrollment once the previous one is stopped", async () => {
    await pg.query(`UPDATE "SequenceEnrollment" SET status = 'STOPPED_MANUAL' WHERE id = 'e1'`);
    await expect(enroll("e5", "s2", "ACTIVE")).resolves.toBeDefined();
  });

  it("is never dropped by a later migration without being recreated", () => {
    let present = false;
    for (const m of migrationFiles()) {
      for (const stmt of m.sql.split(";")) {
        if (!stmt.includes("SequenceEnrollment_one_active_per_lead")) continue;
        if (/DROP\s+INDEX/i.test(stmt)) present = false;
        if (/CREATE\s+UNIQUE\s+INDEX/i.test(stmt)) present = true;
      }
    }
    expect(present).toBe(true);
  });
});

describe("20261130000000_step_gaps data migration", () => {
  it("converts cumulative step offsets to gaps and leaves non-cumulative sequences alone", async () => {
    const files = migrationFiles();
    const idx = files.findIndex((m) => m.name.endsWith("_step_gaps"));
    expect(idx).toBeGreaterThan(0);

    const fresh = new PGlite();
    try {
      for (const m of files.slice(0, idx)) await fresh.exec(m.sql);
      await fresh.exec(`
        INSERT INTO "Workspace" (id, name, handle, slug, "updatedAt") VALUES ('w', 'W', 'w', 'w', now());
        INSERT INTO "Sequence" (id, "workspaceId", name, "updatedAt") VALUES ('cum', 'w', 'Cumulative', now()), ('odd', 'w', 'Odd', now());
        INSERT INTO "SequenceStep" (id, "sequenceId", "order", "delayDays", channel) VALUES
          ('c0', 'cum', 0, 0, 'EMAIL'), ('c1', 'cum', 1, 3, 'EMAIL'), ('c2', 'cum', 2, 7, 'EMAIL'), ('c3', 'cum', 3, 14, 'EMAIL'),
          ('o0', 'odd', 0, 0, 'EMAIL'), ('o1', 'odd', 1, 5, 'EMAIL'), ('o2', 'odd', 2, 2, 'EMAIL');
      `);
      for (const m of files.slice(idx)) await fresh.exec(m.sql);

      const { rows } = await fresh.query<{ id: string; delayDays: number }>(
        `SELECT id, "delayDays" FROM "SequenceStep" ORDER BY "sequenceId", "order"`,
      );
      const byId = Object.fromEntries(rows.map((r) => [r.id, r.delayDays]));
      expect([byId.c0, byId.c1, byId.c2, byId.c3]).toEqual([0, 3, 4, 7]);
      expect([byId.o0, byId.o1, byId.o2]).toEqual([0, 5, 2]); // not monotonic → untouched
    } finally {
      await fresh.close();
    }
  });
});

describe("Suppression email-or-domain check constraint", () => {
  it("rejects a suppression with neither email nor domain", async () => {
    await expect(
      pg.query(`INSERT INTO "Suppression" (id, reason) VALUES ('x1', 'MANUAL')`),
    ).rejects.toThrow(/Suppression_email_or_domain/);
  });

  it("accepts email-only and domain-only suppressions, unique per value", async () => {
    await pg.query(`INSERT INTO "Suppression" (id, email, reason) VALUES ('x2', 'a@b.com', 'UNSUBSCRIBED')`);
    await pg.query(`INSERT INTO "Suppression" (id, domain, reason) VALUES ('x3', 'b.com', 'BOUNCED')`);
    await expect(
      pg.query(`INSERT INTO "Suppression" (id, email, reason) VALUES ('x4', 'a@b.com', 'MANUAL')`),
    ).rejects.toThrow(/Suppression_email_key/);
  });
});
