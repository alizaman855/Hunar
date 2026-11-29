import "server-only";
import type { UserRole } from "@prisma/client";
import { db } from "@/server/db";
import { env } from "@/server/env";

/**
 * Who may use the app:
 *  • emails in ALLOWED_EMAILS → OWNER (bootstrap; can't be locked out from the UI)
 *  • active User rows added in Settings → Team → their stored role
 * Returns null when the email isn't allowed.
 */
export async function resolveAccess(email: string): Promise<UserRole | null> {
  const normalized = email.trim().toLowerCase();
  if (env().ALLOWED_EMAILS.includes(normalized)) return "OWNER";

  const user = await db.user.findUnique({
    where: { email: normalized },
    select: { role: true, active: true },
  });
  return user?.active ? user.role : null;
}
