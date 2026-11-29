import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { db } from "@/server/db";
import { resolveAccess } from "@/server/auth/access";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,

    async signIn({ account, profile, user }) {
      if (account?.provider !== "google") return false;
      if (!profile?.email_verified) return false;

      const email = user.email?.toLowerCase();
      if (!email) return false;

      const role = await resolveAccess(email);
      if (!role) return false; // → /login?error=AccessDenied

      await db.user.upsert({
        where: { email },
        create: { email, name: user.name, image: user.image, role, lastLoginAt: new Date() },
        update: { name: user.name, image: user.image, role, lastLoginAt: new Date() },
      });
      return true;
    },

    async jwt({ token, user }) {
      if (user?.email) {
        token.email = user.email.toLowerCase();
        token.role = (await resolveAccess(token.email)) ?? undefined;
      }
      return token;
    },

    session({ session, token }) {
      if (session.user) {
        session.user.email = token.email ?? session.user.email;
        session.user.role = token.role;
      }
      return session;
    },
  },
});
