"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ExternalLink, FileSpreadsheet, Loader2, ShieldAlert, Upload } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { countryFlag } from "@/lib/countries";
import { cn } from "@/lib/utils";
import { LEAD_STATUS_LABEL } from "@/features/leads/constants";
import { analyzeImport, commitImport, previewImport } from "@/features/leads/import/actions";
import { IMPORT_FIELDS, type ColumnMapping, type ImportField } from "@/features/leads/import/mapping";
import type {
  AnalyzeResult,
  CommitResult,
  ImportInput,
  PreviewResult,
  PreviewRow,
  RowAction,
} from "@/features/leads/import/types";

type WorkspaceOption = { id: string; handle: string; name: string };
type Props = { ws: string; currentWorkspaceId: string; workspaces: WorkspaceOption[] };
type SheetConfig = { workspaceId: string | null; mapping: ColumnMapping };
type Decision = { action: RowAction; mergeIntoId?: string };

const SKIP = "__skip";
const IGNORE = "__ignore";
const PAGE = 100;

export function ImportWizard({ ws, currentWorkspaceId, workspaces }: Props) {
  const [step, setStep] = useState<"upload" | "map" | "preview" | "done">("upload");
  const [pending, startTransition] = useTransition();
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [config, setConfig] = useState<Record<number, SheetConfig>>({});
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [result, setResult] = useState<CommitResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const wsById = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces]);

  // ── Step 1: upload ──
  function upload(file: File) {
    const fd = new FormData();
    fd.set("file", file);
    fd.set("workspaceId", currentWorkspaceId);
    startTransition(async () => {
      const res = await analyzeImport(fd);
      if (!res.ok) return void toast.error(res.error);
      const leadSheets = res.data.sheets.filter((s) => s.isLeadSheet);
      if (!leadSheets.length) return void toast.error("No lead tabs found. The header row needs a Brand / Business column.");
      setAnalysis(res.data);
      setConfig(
        Object.fromEntries(
          res.data.sheets.map((s) => [s.index, { workspaceId: s.isLeadSheet ? s.suggestedWorkspaceId : null, mapping: s.mapping }]),
        ),
      );
      setStep("map");
    });
  }

  function buildInput(): ImportInput | null {
    if (!analysis) return null;
    const sheets = analysis.sheets
      .filter((s) => s.isLeadSheet && config[s.index]?.workspaceId && s.rows.length)
      .map((s) => ({
        index: s.index,
        name: s.name,
        workspaceId: config[s.index]!.workspaceId!,
        mapping: config[s.index]!.mapping,
        rows: s.rows,
      }));
    return sheets.length ? { fileName: analysis.fileName, sheets } : null;
  }

  // ── Step 2 → 3: dry run ──
  function runPreview() {
    const input = buildInput();
    if (!input) return void toast.error("Map at least one tab with rows to a workspace.");
    if (input.sheets.some((s) => !s.mapping.includes("businessName"))) {
      return void toast.error("Every imported tab needs a column mapped to Business name.");
    }
    startTransition(async () => {
      const res = await previewImport(input);
      if (!res.ok) return void toast.error(res.error);
      setPreview(res.data);
      setDecisions(
        Object.fromEntries(
          res.data.rows.map((r) => [r.key, { action: r.defaultAction, mergeIntoId: r.dbMatches[0]?.id }]),
        ),
      );
      setStep("preview");
    });
  }

  // ── Step 3: commit ──
  function commit() {
    const input = buildInput();
    if (!input) return;
    startTransition(async () => {
      const res = await commitImport({ ...input, decisions });
      if (!res.ok) return void toast.error(res.error);
      setResult(res.data);
      setStep("done");
    });
  }

  if (step === "upload") {
    return (
      <Card>
        <CardContent className="py-6">
          <label
            htmlFor="import-file"
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files[0];
              if (f) upload(f);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed p-10 text-center transition-colors",
              dragOver ? "border-primary bg-accent/50" : "hover:bg-muted/50",
            )}
          >
            {pending ? <Loader2 className="size-8 animate-spin text-gold" /> : <FileSpreadsheet className="size-8 text-gold" />}
            <span className="font-medium">{pending ? "Reading file…" : "Drop your tracker here or click to choose"}</span>
            <span className="max-w-md text-sm text-muted-foreground">
              .xlsx, .xls, .ods or .csv. Each tab named after a page (thehunar.pk, thehunarleather, hunarinstruments) is matched to its
              workspace automatically. Nothing is saved until you confirm.
            </span>
            <input
              id="import-file"
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.xlsx,.xlsm,.xls,.ods"
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </label>
        </CardContent>
      </Card>
    );
  }

  if (step === "map" && analysis) {
    const leadSheets = analysis.sheets.filter((s) => s.isLeadSheet);
    const otherSheets = analysis.sheets.filter((s) => !s.isLeadSheet);
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{analysis.fileName}</span> · check which workspace each tab goes to and how
          columns map. Calculated columns (#, Follow-ups, Order Value) are ignored.
        </p>

        {leadSheets.map((sheet) => {
          const cfg = config[sheet.index]!;
          const setCfg = (patch: Partial<SheetConfig>) => setConfig((c) => ({ ...c, [sheet.index]: { ...c[sheet.index]!, ...patch } }));
          return (
            <Card key={sheet.index}>
              <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileSpreadsheet className="size-4 text-gold" /> {sheet.name}
                  </CardTitle>
                  <CardDescription>
                    {sheet.rows.length} row{sheet.rows.length === 1 ? "" : "s"} with data · header on row {sheet.headerRowNumber}
                    {sheet.skippedEmptyRows > 0 && ` · ${sheet.skippedEmptyRows} empty rows skipped`}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Import into</span>
                  <Select value={cfg.workspaceId ?? SKIP} onValueChange={(v) => setCfg({ workspaceId: v === SKIP ? null : v })}>
                    <SelectTrigger className="w-52" aria-label={`Workspace for ${sheet.name}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {workspaces.map((w) => (
                        <SelectItem key={w.id} value={w.id}>
                          @{w.handle}
                        </SelectItem>
                      ))}
                      <SelectItem value={SKIP}>Skip this tab</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              {cfg.workspaceId && (
                <CardContent>
                  <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                    {sheet.headers.map((header, col) => {
                      if (!header && !cfg.mapping[col]) return null;
                      const value = cfg.mapping[col] ?? IGNORE;
                      return (
                        <div key={col} className="flex items-center justify-between gap-2">
                          <span className={cn("truncate text-sm", value === IGNORE && "text-muted-foreground line-through")} title={header}>
                            {header || `Column ${col + 1}`}
                          </span>
                          <Select
                            value={value}
                            onValueChange={(v) => {
                              const next = [...cfg.mapping];
                              // A field can only be mapped once.
                              for (let i = 0; i < next.length; i++) if (next[i] === v) next[i] = null;
                              next[col] = v === IGNORE ? null : (v as ImportField);
                              setCfg({ mapping: next });
                            }}
                          >
                            <SelectTrigger className="h-8 w-44 shrink-0" aria-label={`Map column ${header}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={IGNORE}>Ignore</SelectItem>
                              {(Object.keys(IMPORT_FIELDS) as ImportField[]).map((f) => (
                                <SelectItem key={f} value={f}>
                                  {IMPORT_FIELDS[f]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}

        {otherSheets.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Skipped (not lead tabs): {otherSheets.map((s) => s.name).join(", ")}
          </p>
        )}

        <div className="flex justify-between gap-2">
          <Button variant="outline" onClick={() => setStep("upload")} disabled={pending}>
            Choose another file
          </Button>
          <Button onClick={runPreview} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" />} Preview import
          </Button>
        </div>
      </div>
    );
  }

  if (step === "preview" && preview) {
    return (
      <PreviewStep
        preview={preview}
        decisions={decisions}
        setDecisions={setDecisions}
        wsById={wsById}
        pending={pending}
        onBack={() => setStep("map")}
        onCommit={commit}
      />
    );
  }

  if (step === "done" && result) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <CheckCircle2 className="size-10 text-emerald-500" />
          <p className="text-lg font-medium">Import complete</p>
          <p className="text-sm text-muted-foreground">
            {result.created} created · {result.merged} merged · {result.skipped} skipped
          </p>
          <div className="flex gap-2">
            <Button asChild>
              <Link href={`/${ws}/leads`}>View leads</Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setAnalysis(null);
                setPreview(null);
                setResult(null);
                setStep("upload");
              }}
            >
              Import another file
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return null;
}

// ───────────────────────────── Preview ─────────────────────────────

type Filter = "all" | "new" | "duplicate" | "invalid" | "example" | "suppressed";

function PreviewStep({
  preview,
  decisions,
  setDecisions,
  wsById,
  pending,
  onBack,
  onCommit,
}: {
  preview: PreviewResult;
  decisions: Record<string, Decision>;
  setDecisions: React.Dispatch<React.SetStateAction<Record<string, Decision>>>;
  wsById: Map<string, WorkspaceOption>;
  pending: boolean;
  onBack: () => void;
  onCommit: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);
  const { counts } = preview;

  const rows = preview.rows.filter((r) => {
    if (filter === "all") return true;
    if (filter === "example") return r.isExample;
    if (filter === "suppressed") return r.suppressed !== null;
    return r.kind === filter;
  });

  const setMany = (pred: (r: PreviewRow) => boolean, action: RowAction) =>
    setDecisions((d) => {
      const next = { ...d };
      for (const r of preview.rows) if (pred(r) && r.kind !== "invalid") next[r.key] = { ...next[r.key], action };
      return next;
    });

  const toCreate = Object.values(decisions).filter((d) => d.action === "create").length;
  const toMerge = Object.values(decisions).filter((d) => d.action === "merge").length;

  const chip = (f: Filter, label: string, n: number, tone?: string) => (
    <button
      type="button"
      onClick={() => {
        setFilter(f);
        setLimit(PAGE);
      }}
      className={cn(
        "rounded-full border px-3 py-1 text-sm tabular-nums transition-colors",
        filter === f ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
        filter !== f && tone,
      )}
    >
      {label} {n}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      {counts.example > 0 && (
        <Alert>
          <AlertTriangle className="size-4" />
          <AlertTitle>
            {counts.example} example row{counts.example === 1 ? "" : "s"} detected
          </AlertTitle>
          <AlertDescription>
            The tracker template ships with an example lead in each tab (Iron Fist Boxing, Northside Moto Co., Sharp Edge Barber Supply).
            They&apos;re set to skip — switch them to Create if they&apos;re real.
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {chip("all", "All", preview.rows.length)}
        {chip("new", "New", counts.new)}
        {chip("duplicate", "Duplicates", counts.duplicate, counts.duplicate ? "text-amber-700 dark:text-amber-300" : undefined)}
        {chip("invalid", "Invalid", counts.invalid, counts.invalid ? "text-destructive" : undefined)}
        {counts.example > 0 && chip("example", "Examples", counts.example)}
        {counts.suppressed > 0 && chip("suppressed", "Suppressed", counts.suppressed, "text-destructive")}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setMany((r) => r.kind === "new" && !r.isExample, "create")}>
            Create all new
          </Button>
          <Button size="sm" variant="outline" onClick={() => setMany((r) => r.kind === "duplicate", "skip")}>
            Skip all duplicates
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20 text-xs">Row</TableHead>
              <TableHead className="text-xs">Lead</TableHead>
              <TableHead className="text-xs">Check</TableHead>
              <TableHead className="w-[19rem] text-xs">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.slice(0, limit).map((row) => (
              <PreviewRowView
                key={row.key}
                row={row}
                workspace={wsById.get(row.workspaceId)}
                decision={decisions[row.key] ?? { action: "skip" }}
                onChange={(d) => setDecisions((all) => ({ ...all, [row.key]: d }))}
              />
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="h-24 text-center text-sm text-muted-foreground">
                  Nothing here.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {rows.length > limit && (
        <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)} className="self-center">
          Show {Math.min(PAGE, rows.length - limit)} more
        </Button>
      )}

      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-popover p-3 shadow-lg">
        <Button variant="outline" onClick={onBack} disabled={pending}>
          Back to mapping
        </Button>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground tabular-nums">
            {toCreate} to create · {toMerge} to merge
          </span>
          <Button onClick={onCommit} disabled={pending || toCreate + toMerge === 0}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} Import
          </Button>
        </div>
      </div>
    </div>
  );
}

function PreviewRowView({
  row,
  workspace,
  decision,
  onChange,
}: {
  row: PreviewRow;
  workspace?: WorkspaceOption;
  decision: Decision;
  onChange: (d: Decision) => void;
}) {
  const d = row.data;
  const invalid = row.kind === "invalid";
  const options: { value: RowAction; label: string; disabled?: boolean }[] = [
    { value: "create", label: row.kind === "duplicate" || row.isExample ? "Create anyway" : "Create", disabled: invalid },
    { value: "merge", label: "Merge", disabled: invalid || row.dbMatches.length === 0 },
    { value: "skip", label: "Skip" },
  ];

  return (
    <TableRow className={cn(decision.action === "skip" && "opacity-60")}>
      <TableCell className="align-top text-xs text-muted-foreground">
        <div className="truncate" title={row.sheetName}>
          {row.sheetName}
        </div>
        row {row.rowNumber}
      </TableCell>
      <TableCell className="align-top">
        <div className="font-medium">{d.businessName || <span className="text-destructive">— no name —</span>}</div>
        <div className="text-xs text-muted-foreground">
          {[
            workspace && `→ @${workspace.handle}`,
            d.country && `${countryFlag(d.country)} ${d.country}`,
            d.email,
            d.instagram && `@${d.instagram}`,
            LEAD_STATUS_LABEL[d.status],
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </TableCell>
      <TableCell className="align-top">
        <div className="flex flex-col gap-1 text-xs">
          <div className="flex flex-wrap gap-1">
            {row.kind === "new" && <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">New</Badge>}
            {row.kind === "duplicate" && <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300">Duplicate</Badge>}
            {invalid && <Badge variant="destructive">Invalid</Badge>}
            {row.isExample && <Badge variant="outline">Example row</Badge>}
            {row.suppressed && (
              <Badge variant="destructive" className="gap-1">
                <ShieldAlert className="size-3" /> Suppressed
              </Badge>
            )}
          </div>
          {row.errors.map((e) => (
            <span key={e} className="text-destructive">
              {e}
            </span>
          ))}
          {row.suppressed && (
            <span className="text-destructive">
              {row.suppressed.value} is on the suppression list ({row.suppressed.reason.toLowerCase()}). If created, it&apos;s marked Do not contact.
            </span>
          )}
          {row.dbMatches.map((m) => (
            <Link
              key={m.id}
              href={`/${m.workspaceSlug}/leads/${m.id}`}
              target="_blank"
              className="inline-flex items-center gap-1 text-amber-800 hover:underline dark:text-amber-300"
            >
              Matches {m.businessName} (@{m.workspaceHandle}) on {m.matchedOn.join(", ")}
              <ExternalLink className="size-3" />
            </Link>
          ))}
          {row.fileMatch && (
            <span className="text-amber-800 dark:text-amber-300">
              Same as {row.fileMatch.sheetName} row {row.fileMatch.rowNumber} in this file
            </span>
          )}
          {row.warnings.map((w) => (
            <span key={w} className="text-muted-foreground">
              ⚠ {w}
            </span>
          ))}
        </div>
      </TableCell>
      <TableCell className="align-top">
        <div className="flex flex-col gap-1.5">
          <div role="radiogroup" aria-label={`Action for row ${row.rowNumber}`} className="inline-flex w-fit rounded-md bg-muted p-0.5">
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={decision.action === o.value}
                disabled={o.disabled}
                onClick={() => onChange({ ...decision, action: o.value })}
                className={cn(
                  "rounded px-2.5 py-1 text-xs whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  decision.action === o.value ? "bg-background font-medium shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
          {decision.action === "merge" && row.dbMatches.length > 1 && (
            <Select value={decision.mergeIntoId} onValueChange={(v) => onChange({ ...decision, mergeIntoId: v })}>
              <SelectTrigger className="h-8 w-full text-xs" aria-label="Merge into">
                <SelectValue placeholder="Merge into…" />
              </SelectTrigger>
              <SelectContent>
                {row.dbMatches.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.businessName} (@{m.workspaceHandle})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {decision.action === "merge" && (
            <span className="text-xs text-muted-foreground">Fills empty fields only; never overwrites.</span>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
