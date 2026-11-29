/**
 * Forgot the password set on the Settings page? This clears it, so ADMIN_PASSWORD from
 * .env works again, and signs out every session.
 *   npm run password:reset
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  await db.settings.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: { passwordHash: null, sessionEpoch: { increment: 1 } },
  });
  console.log("✓ Password reset. Log in with ADMIN_PASSWORD from .env.");
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
