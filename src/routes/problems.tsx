import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, ArrowRight, Check, CheckCircle2, Clipboard, Download, FileCode2, Github, History, LoaderCircle, ShieldCheck, Wrench } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/workspace/WorkspaceProvider";
import { REPAIR_LANGUAGES, repairInputSchema, type RepairInput, type RepairReport } from "@/lib/repair";
import { createRepairPatch } from "@/lib/repair-patch";
import { repairCodeWithAI } from "@/lib/repair.functions";
import { cn } from "@/lib/utils";

const REPORTS_KEY = "alther:repair-reports:v1";
const DRAFT_KEY = "alther:repair-draft";

export const Route = createFileRoute("/problems")({
  head: () => ({
    meta: [
      { title: "Alther Problems — AI diagnosis and code repair" },
      { name: "description", content: "Submit broken code and its error, receive a precise AI diagnosis, and apply the corrected file to your Alther workspace." },
      { property: "og:title", content: "Alther Problems — AI diagnosis and code repair" },
      { property: "og:description", content: "Turn an error report into a diagnosed, corrected, downloadable code fix." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProblemsPage,
});

function isDraft(value: unknown): value is RepairInput {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  return typeof draft.filename === "string" && typeof draft.language === "string" && typeof draft.code === "string" && typeof draft.error === "string";
}

export function ProblemsPage() {
  const { activeFile, applyRepair } = useWorkspace();
  const [filename, setFilename] = useState(activeFile.name);
  const [language, setLanguage] = useState<RepairInput["language"]>(activeFile.language as RepairInput["language"]);
  const [fileId, setFileId] = useState<string | undefined>(activeFile.id);
  const [code, setCode] = useState(activeFile.content);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [selected, setSelected] = useState<RepairReport | null>(null);
  const [reports, setReports] = useState<RepairReport[]>([]);
  const [copied, setCopied] = useState(false);
  const hydratedRef = useRef(false);
  const repair = useServerFn(repairCodeWithAI);
  const navigate = useNavigate();

  useEffect(() => {
    const rawDraft = window.sessionStorage.getItem(DRAFT_KEY);
    if (rawDraft) {
      try {
        const draft: unknown = JSON.parse(rawDraft);
        if (isDraft(draft) && REPAIR_LANGUAGES.includes(draft.language)) {
          setFilename(draft.filename);
          setLanguage(draft.language);
          setCode(draft.code);
          setError(draft.error);
          setFileId(draft.fileId);
        }
      } catch {
        // Ignore a damaged draft and keep the active workspace file.
      }
      window.sessionStorage.removeItem(DRAFT_KEY);
    }
    try {
      const stored = window.localStorage.getItem(REPORTS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as unknown;
        if (Array.isArray(parsed)) setReports(parsed.filter((item): item is RepairReport => Boolean(item && typeof item === "object" && "id" in item && "result" in item)).slice(0, 12));
      }
    } catch {
      window.localStorage.removeItem(REPORTS_KEY);
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    window.localStorage.setItem(REPORTS_KEY, JSON.stringify(reports));
  }, [reports]);

  const submitRepair = async (event: React.FormEvent) => {
    event.preventDefault();
    setRequestError("");
    setCopied(false);
    const parsed = repairInputSchema.safeParse({ filename, language, code, error, ...(fileId ? { fileId } : {}) });
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Check the report and try again.";
      setRequestError(message);
      return;
    }

    setSubmitting(true);
    try {
      const response = await repair({ data: parsed.data });
      if (!response.ok) {
        setRequestError(response.error);
        return;
      }
      const appliedFileId = applyRepair({
        ...(parsed.data.fileId ? { fileId: parsed.data.fileId } : {}),
        filename: parsed.data.filename,
        language: parsed.data.language,
        content: response.result.fixedCode,
      });
      const report: RepairReport = {
        id: `repair-${crypto.randomUUID()}`,
        createdAt: new Date().toISOString(),
        input: parsed.data,
        result: response.result,
        appliedFileId,
      };
      setReports((current) => [report, ...current].slice(0, 12));
      setSelected(report);
      toast.success("Fix applied to your workspace");
    } catch {
      setRequestError("The repair could not be reached. Your original code is unchanged; please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const copyFixedCode = async () => {
    if (!selected) return;
    await navigator.clipboard.writeText(selected.result.fixedCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const downloadPatch = () => {
    if (!selected) return;
    const patch = createRepairPatch(selected.input.filename, selected.input.code, selected.result.fixedCode);
    const url = URL.createObjectURL(new Blob([patch], { type: "text/x-patch;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${selected.input.filename.replaceAll("/", "-")}.patch`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="min-h-[calc(100svh-4rem)] bg-background">
      <div className="mx-auto max-w-[1500px] px-4 py-10 sm:px-6 lg:py-14">
        <div className="mb-9 max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/8 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-primary">
            <Wrench className="h-3.5 w-3.5" /> Alther AI repair
          </div>
          <h1 className="text-balance font-display text-4xl font-semibold tracking-tight sm:text-5xl">A clear path from error to fixed code.</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
            Submit one file and describe what went wrong. The model diagnoses the cause, rewrites the file, and applies the fix to your workspace.
          </p>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-2">
          <section className="overflow-hidden rounded-xl border border-border bg-panel shadow-panel">
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <FileCode2 className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">New problem report</h2>
            </div>
            <form onSubmit={(event) => void submitRepair(event)} className="space-y-5 p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-2 text-sm font-medium">
                  <span>Filename</span>
                  <input value={filename} onChange={(event) => setFilename(event.target.value)} maxLength={120} className="h-10 w-full rounded-md border border-input bg-background px-3 font-mono text-xs outline-none focus:ring-1 focus:ring-ring" placeholder="main.al" />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  <span>Language</span>
                  <select value={language} onChange={(event) => setLanguage(event.target.value as RepairInput["language"])} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus:ring-1 focus:ring-ring">
                    {REPAIR_LANGUAGES.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              </div>
              <label className="block space-y-2 text-sm font-medium">
                <span>Source code</span>
                <textarea value={code} onChange={(event) => setCode(event.target.value)} spellCheck={false} maxLength={60_000} className="alther-code min-h-64 w-full resize-y rounded-md border border-input bg-editor p-4 font-mono text-xs leading-6 text-editor-foreground outline-none focus:ring-1 focus:ring-ring" placeholder="Paste the complete file here" />
                <span className="block text-right font-mono text-[10px] font-normal text-muted-foreground">{code.length.toLocaleString()} / 60,000</span>
              </label>
              <label className="block space-y-2 text-sm font-medium">
                <span>Error or unexpected behavior</span>
                <textarea value={error} onChange={(event) => setError(event.target.value)} maxLength={8_000} className="min-h-28 w-full resize-y rounded-md border border-input bg-background p-3 text-sm leading-6 outline-none focus:ring-1 focus:ring-ring" placeholder="Paste the stack trace, compiler message, or describe what should happen instead." />
              </label>

              {requestError && (
                <div role="alert" className="flex gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm leading-6 text-destructive">
                  <AlertCircle className="mt-1 h-4 w-4 shrink-0" /> {requestError}
                </div>
              )}

              <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex max-w-sm items-start gap-2 text-[11px] leading-5 text-muted-foreground">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Remove passwords and private keys before submitting. Reports stay in this browser.
                </p>
                <Button type="submit" disabled={submitting} className="h-10 shrink-0 gap-2 px-5">
                  {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Wrench className="h-4 w-4" />}
                  {submitting ? "Diagnosing and repairing…" : "Diagnose and fix"}
                </Button>
              </div>
            </form>
          </section>

          <section className={cn("min-h-[460px] overflow-hidden rounded-xl border bg-panel shadow-panel", selected ? "border-primary/30" : "border-border")}>
            <div className="flex h-14 items-center justify-between border-b border-border px-5">
              <h2 className="text-sm font-semibold">Repair result</h2>
              {selected && <span className="flex items-center gap-1.5 text-xs text-signal-ok"><CheckCircle2 className="h-4 w-4" /> Applied to workspace</span>}
            </div>
            {submitting ? (
              <div className="flex min-h-[400px] flex-col items-center justify-center p-8 text-center">
                <div className="repair-scanner mb-6 h-16 w-16 rounded-2xl border border-primary/30 bg-primary/10"><Wrench className="h-6 w-6 text-primary" /></div>
                <h3 className="font-display text-xl font-semibold">Reading the failure</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">The model is tracing the cause and preparing a complete replacement file. Keep this page open.</p>
              </div>
            ) : selected ? (
              <div className="p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-signal-ok" />
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{selected.input.filename} · {selected.result.confidence} confidence</p>
                    <h3 className="mt-2 text-xl font-semibold leading-7">{selected.result.summary}</h3>
                  </div>
                </div>
                <div className="mt-5 rounded-lg border border-border bg-background/60 p-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-primary">Diagnosis</h4>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{selected.result.diagnosis}</p>
                </div>
                <div className="mt-5 space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-primary">What changed</h4>
                  {selected.result.changes.map((change, index) => (
                    <div key={`${change.title}-${index}`} className="flex gap-3 text-sm leading-6">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <p className="text-muted-foreground"><strong className="font-medium text-foreground">{change.title}.</strong> {change.detail}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-5 overflow-hidden rounded-lg border border-border">
                  <div className="flex items-center justify-between border-b border-border bg-surface-elevated px-3 py-2">
                    <span className="font-mono text-[11px] text-muted-foreground">Corrected file</span>
                    <button type="button" onClick={() => void copyFixedCode()} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                      {copied ? <Check className="h-3.5 w-3.5 text-signal-ok" /> : <Clipboard className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <pre className="alther-code-block max-h-80 overflow-auto rounded-none border-0 p-4 text-xs leading-6 text-editor-foreground"><code>{selected.result.fixedCode}</code></pre>
                </div>
                <div className="mt-4 rounded-lg border border-border bg-background/50 p-3 text-xs leading-5 text-muted-foreground">
                  <strong className="font-medium text-foreground">Verify:</strong> {selected.result.verification}
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button onClick={() => { void navigate({ to: "/editor" }); }} className="gap-2">Open fixed file <ArrowRight className="h-4 w-4" /></Button>
                  <Button variant="outline" onClick={downloadPatch}><Download className="h-4 w-4" /> GitHub patch</Button>
                  <Button variant="outline" asChild><a href="https://github.com/Idontlikeurmom/Alther" target="_blank" rel="noreferrer"><Github className="h-4 w-4" /> Repository</a></Button>
                </div>
                <p className="mt-3 text-[11px] leading-5 text-muted-foreground">The file is already updated here. Download the patch for Idontlikeurmom/Alther; direct pull requests require the GitHub connection.</p>
              </div>
            ) : (
              <div className="flex min-h-[400px] flex-col items-center justify-center p-8 text-center">
                <div className="mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-border bg-secondary"><Wrench className="h-5 w-5 text-muted-foreground" /></div>
                <h3 className="font-display text-xl font-semibold">Your fix will appear here</h3>
                <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">You’ll get the root cause, a complete corrected file, verification steps, and a patch for GitHub.</p>
              </div>
            )}
          </section>
        </div>

        {reports.length > 0 && (
          <section className="mt-10 border-t border-border pt-8">
            <div className="mb-4 flex items-center gap-2"><History className="h-4 w-4 text-primary" /><h2 className="text-sm font-semibold">Recent repairs in this browser</h2></div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {reports.map((report) => (
                <button key={report.id} type="button" onClick={() => { setSelected(report); setCopied(false); }} className={cn("rounded-lg border bg-panel p-4 text-left transition-colors hover:border-primary/40", selected?.id === report.id ? "border-primary/50" : "border-border")}>
                  <div className="flex items-center justify-between gap-3"><span className="truncate font-mono text-xs text-foreground">{report.input.filename}</span><CheckCircle2 className="h-4 w-4 shrink-0 text-signal-ok" /></div>
                  <p className="mt-2 line-clamp-2 text-sm leading-5 text-muted-foreground">{report.result.summary}</p>
                  <p className="mt-3 text-[11px] text-muted-foreground">{new Date(report.createdAt).toLocaleString()}</p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
