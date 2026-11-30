"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pause, Play, Square } from "lucide-react";
import { toast } from "sonner";
import type { EnrollmentStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { pauseEnrollment, resumeEnrollment, stopEnrollmentAction } from "@/features/sequences/actions";

export function EnrollmentControls({ ws, id, status }: { ws: string; id: string; status: EnrollmentStatus }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error ?? "Failed");
      toast.success(done);
      router.refresh();
    });

  if (status !== "ACTIVE" && status !== "PAUSED") return null;
  return (
    <div className="flex items-center justify-end gap-1">
      {pending && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
      {status === "ACTIVE" ? (
        <Button size="xs" variant="outline" disabled={pending} onClick={() => act(() => pauseEnrollment(ws, id), "Paused")}>
          <Pause className="size-3.5" /> Pause
        </Button>
      ) : (
        <Button size="xs" variant="outline" disabled={pending} onClick={() => act(() => resumeEnrollment(ws, id), "Resumed")}>
          <Play className="size-3.5" /> Resume
        </Button>
      )}
      <Button
        size="xs"
        variant="ghost"
        className="text-destructive [&_svg]:text-destructive"
        disabled={pending}
        onClick={() => act(() => stopEnrollmentAction(ws, id), "Stopped")}
      >
        <Square className="size-3.5" /> Stop
      </Button>
    </div>
  );
}
