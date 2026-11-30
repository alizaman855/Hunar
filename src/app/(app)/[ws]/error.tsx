"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function WorkspaceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
        <span className="inline-flex size-10 items-center justify-center rounded-full border border-border">
          <AlertTriangle className="size-[18px] text-destructive" />
        </span>
        <h2 className="type-section-title">Something went wrong</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          {error.digest ? `Error reference: ${error.digest}` : error.message}
        </p>
        <Button onClick={reset} variant="outline">
          Try again
        </Button>
      </CardContent>
    </Card>
  );
}
