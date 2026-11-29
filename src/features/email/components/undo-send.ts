"use client";

import { toast } from "sonner";
import { cancelQueuedEmail, sendQueuedEmail } from "@/features/email/actions";

/**
 * Shows the "Sending in 10s · Undo" toast and sends when it runs out.
 * Timers live at module level (not in a component), so navigating inside the app
 * doesn't cancel the send. If the tab is closed, the email stays QUEUED and can be
 * sent from the Email log (or by the send-queue cron, if configured).
 */
export function startUndoableSend(opts: { ws: string; id: string; to: string; seconds: number; onSettled?: () => void }) {
  const { ws, id, to, seconds, onSettled } = opts;
  const toastId = `send-${id}`;
  const deadline = Date.now() + seconds * 1000;
  let done = false;

  const tick = () => {
    if (done) return;
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    toast(`Sending to ${to} in ${left}s`, {
      id: toastId,
      duration: Infinity,
      dismissible: false,
      action: {
        label: "Undo",
        onClick: (e) => {
          e.preventDefault();
          void undo();
        },
      },
    });
  };

  const interval = setInterval(tick, 1000);
  tick();

  const timer = setTimeout(async () => {
    if (done) return;
    done = true;
    clearInterval(interval);
    toast.loading(`Sending to ${to}…`, { id: toastId, duration: Infinity, action: undefined });
    try {
      const res = await sendQueuedEmail(ws, id);
      if (!res.ok) toast.error(res.error, { id: toastId, duration: 8000 });
      else if (res.data.status === "SENT") toast.success(`Sent to ${to}`, { id: toastId, duration: 5000 });
      else if (res.data.status === "FAILED") toast.error(res.data.error, { id: toastId, duration: 15000 });
      else toast.info(res.data.reason, { id: toastId, duration: 5000 });
    } catch {
      toast.error("Couldn't reach the server. The email is still queued — send it from the Email log.", { id: toastId, duration: 15000 });
    }
    onSettled?.();
  }, seconds * 1000);

  async function undo() {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearInterval(interval);
    const res = await cancelQueuedEmail(ws, id);
    if (res.ok) toast.success("Email cancelled — nothing was sent.", { id: toastId, duration: 4000, action: undefined });
    else toast.error(res.error, { id: toastId, duration: 8000 });
    onSettled?.();
  }
}
