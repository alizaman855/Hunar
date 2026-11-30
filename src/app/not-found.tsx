import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="flex flex-col items-center gap-4 text-center">
        <Logo className="items-center" />
        <h1 className="type-page-title">Page not found</h1>
        <p className="text-sm text-muted-foreground">That workspace or page doesn&apos;t exist.</p>
        <Button asChild>
          <Link href="/">Go to dashboard</Link>
        </Button>
      </div>
    </main>
  );
}
