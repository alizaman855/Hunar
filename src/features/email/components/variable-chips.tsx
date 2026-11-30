"use client";

import { Button } from "@/components/ui/button";
import { TEMPLATE_VARIABLES } from "@/features/email/render";

/** Inserts {{variable}} at the cursor of the given textarea/input. */
export function insertAtCursor(
  el: HTMLTextAreaElement | HTMLInputElement | null,
  current: string,
  token: string,
  onChange: (value: string) => void,
) {
  const start = el?.selectionStart ?? current.length;
  const end = el?.selectionEnd ?? current.length;
  const next = current.slice(0, start) + token + current.slice(end);
  onChange(next);
  requestAnimationFrame(() => {
    if (!el) return;
    el.focus();
    el.setSelectionRange(start + token.length, start + token.length);
  });
}

export function VariableChips({ onInsert }: { onInsert: (token: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground">Insert:</span>
      {TEMPLATE_VARIABLES.map((v) => (
        <Button
          key={v}
          type="button"
          variant="outline"
          size="xs"
          className="rounded-sm bg-transparent font-mono text-xs font-normal text-muted-foreground hover:text-foreground"
          // Keep the textarea's selection: don't steal focus on mousedown.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert(`{{${v}}}`)}
        >
          {`{{${v}}}`}
        </Button>
      ))}
    </div>
  );
}
