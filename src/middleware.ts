import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionKeysFromEnv, verifySessionToken } from "@/lib/session";

/**
 * Protects every page except /login. /api/cron/* is excluded by the matcher and keeps
 * its own CRON_SECRET / QStash signature check. Server code re-checks the session
 * (requireUser) so a middleware bypass alone can't expose data.
 */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const valid = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, sessionKeysFromEnv());

  if (pathname === "/login" || pathname.startsWith("/login/")) {
    return valid ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  }
  if (valid) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const login = new URL("/login", req.url);
  if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!api/cron|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
