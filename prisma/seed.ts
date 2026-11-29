/**
 * Idempotent seed: creates anything missing and never overwrites rows you've edited.
 *   npm run db:seed
 */
import { PrismaClient } from "@prisma/client";
import { DEFAULT_SEQUENCE, DM_TEMPLATES, WORKSPACES, templatesFor, type TemplateKey } from "./seed-data";

const db = new PrismaClient();

async function main() {
  await db.settings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  console.log("✓ settings");

  for (const ws of WORKSPACES) {
    const workspace = await db.workspace.upsert({
      where: { handle: ws.handle },
      create: {
        handle: ws.handle,
        slug: ws.slug,
        name: ws.name,
        description: ws.description,
        color: ws.color,
        sortOrder: ws.sortOrder,
        fromName: ws.fromName,
        defaultSignature: ws.signature,
      },
      update: {},
    });

    const templateIds = {} as Record<TemplateKey, string>;
    for (const t of templatesFor(ws)) {
      const template = await db.emailTemplate.upsert({
        where: { workspaceId_name: { workspaceId: workspace.id, name: t.name } },
        create: { workspaceId: workspace.id, name: t.name, subject: t.subject, body: t.body, category: t.category },
        update: {},
      });
      templateIds[t.key] = template.id;
    }

    const existing = await db.sequence.findUnique({
      where: { workspaceId_name: { workspaceId: workspace.id, name: DEFAULT_SEQUENCE.name } },
    });
    if (!existing) {
      await db.sequence.create({
        data: {
          workspaceId: workspace.id,
          name: DEFAULT_SEQUENCE.name,
          description: DEFAULT_SEQUENCE.description,
          steps: {
            create: DEFAULT_SEQUENCE.steps.map((s) => ({
              order: s.order,
              delayDays: s.delayDays,
              channel: "EMAIL" as const,
              templateId: templateIds[s.template],
            })),
          },
        },
      });
    }

    for (const t of DM_TEMPLATES) {
      await db.dmTemplate.upsert({
        where: { workspaceId_name: { workspaceId: workspace.id, name: t.name } },
        create: { workspaceId: workspace.id, name: t.name, body: t.body },
        update: {},
      });
    }

    console.log(`✓ @${ws.handle}: 4 templates, ${DM_TEMPLATES.length} DM templates, default sequence ${existing ? "(kept)" : "(created)"}`);
  }
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
