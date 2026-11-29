import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { passwordMatches } from "@/lib/session";
import { env } from "@/server/env";
import { getSettings } from "@/server/settings";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;

/** "scrypt$<salt b64>$<hash b64>" */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 32);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPasswordHash(password: string, stored: string): Promise<boolean> {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await scrypt(password, Buffer.from(salt, "base64"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * The login password: the one set on the Settings page if any, otherwise ADMIN_PASSWORD
 * from .env. `npm run password:reset` clears the Settings one.
 */
export async function checkLoginPassword(input: string): Promise<boolean> {
  const { passwordHash } = await getSettings();
  if (passwordHash) return verifyPasswordHash(input, passwordHash);
  return passwordMatches(input, env().ADMIN_PASSWORD);
}
