"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { generateFirstLine } from "@/features/ai/actions";
import { AI_DISABLED_TEXT } from "@/features/ai/constants";
import { EditableField } from "@/features/leads/components/detail/editable-field";
import { useSaveField } from "@/features/leads/components/detail/use-save-field";

/** {{personalLine}}: edit by hand, or generate a suggestion and approve it. */
export function PersonalLineCard({ ws, leadId, personalLine, aiEnabled }: { ws: string; leadId: string; personalLine: string | null; aiEnabled: boolean }) {
  const saveField = useSaveField(ws, leadId);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [generating, startGenerate] = useTransition();
  const [saving, startSave] = useTransition();

  const generate = (n: number) =>
    startGenerate(async () => {
      const res = await generateFirstLine(ws, leadId, n);
      if (!res.ok) return void toast.error(res.error);
      setAttempt(n);
      setSuggestion(res.data.text);
    });

  const approve = () =>
    startSave(async () => {
      if (!suggestion?.trim()) return;
      if (await saveField({ personalLine: suggestion.trim() })) {
        toast.success("First line saved");
        setSuggestion(null);
      }
    });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-0">
        <CardTitle className="text-sm">Personal first line</CardTitle>
        {aiEnabled ? (
          <Button size="sm" variant="outline" onClick={() => generate(personalLine || suggestion ? attempt + 1 : 0)} disabled={generating}>
            {generating ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Generate first line
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">{AI_DISABLED_TEXT}</span>
        )}
      </CardHeader>
      <CardContent className="grid gap-3">
        <dl>
          <EditableField
            label="Personal first line"
            kind="textarea"
            value={personalLine}
            placeholder="One specific opening sentence, used as {{personalLine}}"
            onSave={(v) => saveField({ personalLine: (v as string | null) ?? null })}
            className="grid-cols-1 sm:grid-cols-1 [&>dt]:sr-only"
          />
        </dl>
        {suggestion !== null && (
          <div className="grid gap-2 rounded-md border border-gold/40 bg-gold/5 p-3">
            <p className="text-xs font-medium text-muted-foreground">Suggestion: edit it, then approve</p>
            <Textarea value={suggestion} onChange={(e) => setSuggestion(e.target.value)} rows={3} aria-label="Suggested first line" />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={approve} disabled={saving || !suggestion.trim()}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Approve
              </Button>
              <Button size="sm" variant="outline" onClick={() => generate(attempt + 1)} disabled={generating}>
                <RefreshCw className="size-4" /> Try again
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSuggestion(null)}>
                <X className="size-4" /> Discard
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
