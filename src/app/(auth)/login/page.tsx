import type { Metadata } from "next";
import { signIn } from "@/auth";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  AccessDenied: "This Google account isn't on the allowlist. Ask the owner to add you in Settings → Team.",
  Configuration: "Sign-in is misconfigured. Check AUTH_SECRET and the Google OAuth credentials.",
};

type Props = { searchParams: Promise<{ error?: string; callbackUrl?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { error, callbackUrl } = await searchParams;
  const redirectTo = safeCallbackPath(callbackUrl);
  const message = error ? (ERRORS[error] ?? "Sign-in failed. Please try again.") : null;

  async function signInWithGoogle() {
    "use server";
    await signIn("google", { redirectTo });
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Logo className="mb-2 text-lg" />
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Leads, outreach and orders for Hunar.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {message && (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              {message}
            </p>
          )}
          <form action={signInWithGoogle}>
            <Button type="submit" className="w-full" size="lg">
              <GoogleIcon />
              Continue with Google
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

/** Auth.js passes an absolute callbackUrl; keep only same-origin paths (no open redirects). */
function safeCallbackPath(callbackUrl: string | undefined): string {
  if (!callbackUrl) return "/";
  if (callbackUrl.startsWith("/") && !callbackUrl.startsWith("//")) return callbackUrl;
  try {
    const url = new URL(callbackUrl);
    return url.origin === new URL(env().APP_URL).origin ? `${url.pathname}${url.search}` : "/";
  } catch {
    return "/";
  }
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="currentColor" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.57-2.47C16.7 3.72 14.56 2.8 12 2.8 6.92 2.8 2.8 6.92 2.8 12s4.12 9.2 9.2 9.2c5.31 0 8.83-3.73 8.83-8.99 0-.6-.07-1.06-.15-1.51Z" />
    </svg>
  );
}
