/**
 * Runs tests/integration against a throwaway in-memory Postgres (PGlite):
 *   1. starts a PGlite wire-protocol server
 *   2. applies prisma/migrations with `prisma migrate deploy`
 *   3. runs `vitest run tests/integration` with TEST_DATABASE_URL set
 *
 *   npm run test:integration
 */
import { spawn } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const port = 5546;
const db = await PGlite.create();
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 10 });
await server.start();

// pgbouncer=true: PGlite shares one backend across connections, so Prisma must not
// cache prepared statements; connection_limit=1 keeps transactions on one connection.
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable&pgbouncer=true&connection_limit=1`;
const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url, TEST_DATABASE_URL: url };
// Async spawn: the PGlite server runs in this process, so the event loop must stay free.
const run = (cmd) =>
  new Promise((resolve) => spawn(cmd, { stdio: "inherit", shell: true, env }).on("exit", (c) => resolve(c ?? 1)));

let code = await run("npx prisma migrate deploy");
// Files share one database, so run them one at a time.
if (code === 0) code = await run("npx vitest run tests/integration --no-file-parallelism");

await server.stop();
await db.close();
process.exit(code);
