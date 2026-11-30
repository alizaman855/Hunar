import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { safeNextPath } from "@/lib/session";
import { LoginForm } from "@/app/(auth)/login/login-form";

export const metadata: Metadata = { title: "Sign in" };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;
  const configured = Boolean(process.env.ADMIN_PASSWORD && process.env.SESSION_SECRET);

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-8">
      <Card className="w-full max-w-sm gap-6 py-8">
        <CardHeader className="gap-2 px-8">
          <Logo className="mb-4" />
          <CardTitle className="type-page-title">Sign in</CardTitle>
          <CardDescription>Leads, outreach and orders for Hunar.</CardDescription>
        </CardHeader>
        <CardContent className="px-8">
          {configured ? (
            <LoginForm next={safeNextPath(next)} />
          ) : (
            <p role="alert" className="rounded-md border border-border p-3 text-sm text-destructive">
              Login isn&apos;t configured. Set <code>ADMIN_PASSWORD</code> and <code>SESSION_SECRET</code> in <code>.env</code>,
              then restart the server.
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
