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
    <main className="grid min-h-dvh place-items-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Logo className="mb-2 text-lg" />
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Leads, outreach and orders for Hunar.</CardDescription>
        </CardHeader>
        <CardContent>
          {configured ? (
            <LoginForm next={safeNextPath(next)} />
          ) : (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              Login isn&apos;t configured. Set <code>ADMIN_PASSWORD</code> and <code>SESSION_SECRET</code> in <code>.env</code>,
              then restart the server.
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
