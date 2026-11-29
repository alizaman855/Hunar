import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

/**
 * Edge-safe Auth.js config (no Prisma). Used by middleware for the cheap
 * "is there a session?" check. The allowlist and DB checks live in `src/auth.ts`
 * and `src/server/auth/guards.ts`, which run on the Node runtime.
 */
export const authConfig = {
  providers: [Google], // reads AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  trustHost: true,
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isLoggedIn = Boolean(auth?.user);

      if (pathname.startsWith("/login")) {
        return isLoggedIn ? Response.redirect(new URL("/", request.nextUrl)) : true;
      }
      if (pathname.startsWith("/api/") && !isLoggedIn) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return isLoggedIn; // false → redirect to /login
    },
  },
} satisfies NextAuthConfig;
