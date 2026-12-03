import { ClientOnly, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Braces, Download, FileCode2, FilePlus2, Play, Plus, Square, Trash2, Wrench, X } from "lucide-react";
import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { ConsolePanel } from "@/components/alther/ConsolePanel";
import { Viewport3D, type Viewport3DHandle } from "@/components/alther/Viewport3D";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/workspace/WorkspaceProvider";
import { runAlther } from "@/lib/alther/interpreter";
import type { ConsoleEntry, RegisteredAgent } from "@/lib/alther/types";
import type { RepairInput } from "@/lib/repair";
import { cn } from "@/lib/utils";

const MonacoWorkspaceEditor = lazy(() => import("@/components/workspace/MonacoWorkspaceEditor"));

export const Route = createFileRoute("/editor")({
  head: () => ({
    meta: [
      { title: "Alther Editor — Your multi-language workspace" },
      { name: "description", content: "Write Alther, JavaScript, TypeScript, Python, C++, web code, and more in a focused professional workspace." },
      { property: "og:title", content: "Alther Editor — Your multi-language workspace" },
      { property: "og:description", content: "A professional multi-language editor with a live Alther runtime, terminal, and 3D output." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EditorPage,
});

function EditorPage() {
  const { files, activeFile, activeFileId, setActiveFileId, updateFile, createFile, deleteFile } = useWorkspace();
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [agents, setAgents] = useState<RegisteredAgent[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [outputTab, setOutputTab] = useState<"terminal" | "viewport">("terminal");
  const [has3D, setHas3D] = useState(false);
  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const navigate = useNavigate();

  const executeCode = useCallback(async () => {
    if (activeFile.language !== "Alther") {
      toast.info(`Running ${activeFile.language} is not available in the browser yet. You can edit and save this file here.`);
      return;
    }
    viewportRef.current?.stopLoop();
    const collected: ConsoleEntry[] = [];
    setLogs([]);
    setAgents([]);
    setDurationMs(null);
    setIsRunning(true);
    const worldAdapter = viewportRef.current?.adapter;
    const result = await runAlther(activeFile.content, {
      ...(worldAdapter ? { world: worldAdapter } : {}),
      onLog: (entry) => {
        collected.push(entry);
        setLogs([...collected]);
      },
    });
    setDurationMs(result.durationMs);
    setHas3D(result.has3D);
    setAgents(result.agents);
    setOutputTab(result.has3D ? "viewport" : "terminal");
    if (!result.has3D || !result.ok) setIsRunning(false);
  }, [activeFile.content, activeFile.language]);

  const handleStop = () => {
    viewportRef.current?.stopLoop();
    setIsRunning(false);
    setLogs((current) => [...current, { id: `stop-${Date.now()}`, level: "system", text: "Execution stopped." }]);
  };

  const handleCreateFile = (event: React.FormEvent) => {
    event.preventDefault();
    const name = newFileName.trim();
    if (!/^[a-zA-Z0-9_.-]+\.[a-zA-Z0-9]+$/.test(name)) {
      toast.error("Use a filename with an extension, such as main.al or app.ts");
      return;
    }
    if (files.some((file) => file.name === name)) {
      toast.error("A file with that name already exists");
      return;
    }
    createFile(name);
    setNewFileName("");
    setNewFileOpen(false);
    setLogs([]);
  };

  const sendToRepair = () => {
    const lastError = [...logs].reverse().find((entry) => entry.level === "error")?.text ?? "";
    const draft: RepairInput = {
      filename: activeFile.name,
      language: activeFile.language as RepairInput["language"],
      code: activeFile.content,
      error: lastError,
      fileId: activeFile.id,
    };
    window.sessionStorage.setItem("alther:repair-draft", JSON.stringify(draft));
    void navigate({ to: "/problems" });
  };

  const downloadFile = () => {
    const blob = new Blob([activeFile.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = activeFile.name;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="flex h-[calc(100svh-4rem)] min-h-[620px] flex-col bg-editor text-editor-foreground">
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-border bg-panel px-3 py-2">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <Braces className="h-4 w-4 text-primary" />
          <span>Workspace</span>
          <span className="text-border">/</span>
          <span className="truncate font-mono text-foreground">{activeFile.name}</span>
          <span className="hidden rounded border border-border px-1.5 py-0.5 text-[10px] sm:inline">{activeFile.language}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={downloadFile} className="h-8 px-2.5 text-muted-foreground">
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download</span>
          </Button>
          <Button variant="outline" size="sm" onClick={sendToRepair} className="h-8 gap-1.5 border-primary/30 bg-primary/5 text-primary hover:bg-primary/10">
            <Wrench className="h-3.5 w-3.5" />
            AI repair
          </Button>
          {isRunning && (
            <Button variant="secondary" size="sm" onClick={handleStop} className="h-8">
              <Square className="h-3 w-3" /> Stop
            </Button>
          )}
          <Button size="sm" onClick={() => void executeCode()} className="h-8 gap-1.5 px-3">
            <Play className="h-3.5 w-3.5" /> Run
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className={cn("w-52 shrink-0 flex-col border-r border-border bg-panel", newFileOpen ? "flex" : "hidden md:flex")}>
          <div className="flex h-10 items-center justify-between px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span>Explorer</span>
            <button type="button" onClick={() => setNewFileOpen((open) => !open)} className="grid h-7 w-7 place-items-center rounded hover:bg-secondary hover:text-foreground" aria-label="Create a new file">
              <FilePlus2 className="h-4 w-4" />
            </button>
          </div>
          {newFileOpen && (
            <form onSubmit={handleCreateFile} className="flex gap-1 border-y border-border p-2">
              <input
                autoFocus
                value={newFileName}
                onChange={(event) => setNewFileName(event.target.value)}
                placeholder="filename.al"
                aria-label="New filename"
                className="h-8 min-w-0 flex-1 rounded border border-input bg-background px-2 font-mono text-xs outline-none focus:ring-1 focus:ring-ring"
              />
              <button type="submit" className="grid h-8 w-8 place-items-center rounded bg-primary text-primary-foreground" aria-label="Add file">
                <Plus className="h-4 w-4" />
              </button>
            </form>
          )}
          <div className="flex-1 overflow-y-auto py-1">
            <div className="mb-1 flex items-center gap-1.5 px-3 py-1.5 text-xs text-muted-foreground">
              <span className="text-primary">⌄</span> ALTHER-PROJECT
            </div>
            {files.map((file) => (
              <div key={file.id} className={cn("group flex items-center pr-1", activeFileId === file.id && "bg-secondary/70")}>
                <button
                  type="button"
                  onClick={() => setActiveFileId(file.id)}
                  className={cn("flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-left text-xs", activeFileId === file.id ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
                >
                  <FileCode2 className={cn("h-3.5 w-3.5 shrink-0", file.language === "Alther" ? "text-primary" : "text-muted-foreground")} />
                  <span className="truncate font-mono">{file.name}</span>
                </button>
                {files.length > 1 && (
                  <button type="button" onClick={() => deleteFile(file.id)} className="hidden h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-destructive group-hover:grid" aria-label={`Delete ${file.name}`}>
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="border-t border-border p-3 text-[11px] leading-5 text-muted-foreground">
            Files save automatically in this browser.
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-10 shrink-0 items-end overflow-x-auto border-b border-border bg-panel">
            {files.map((file) => (
              <div key={file.id} className={cn("flex h-10 shrink-0 items-center border-r border-border", activeFileId === file.id ? "border-t-2 border-t-primary bg-editor" : "text-muted-foreground")}>
                <button type="button" onClick={() => setActiveFileId(file.id)} className="flex h-full items-center gap-2 px-3 font-mono text-xs">
                  <FileCode2 className={cn("h-3.5 w-3.5", activeFileId === file.id && "text-primary")} />
                  {file.name}
                </button>
                {files.length > 1 && (
                  <button type="button" onClick={() => deleteFile(file.id)} className="mr-1 grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={`Close ${file.name}`}>
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
            <button type="button" onClick={() => setNewFileOpen(true)} className="grid h-10 w-10 shrink-0 place-items-center text-muted-foreground hover:text-foreground md:hidden" aria-label="Create a file">
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <div className="min-h-[260px] flex-1 bg-editor">
            <ClientOnly fallback={<div className="grid h-full place-items-center text-sm text-muted-foreground">Preparing your workspace…</div>}>
              <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted-foreground">Loading Monaco…</div>}>
                <MonacoWorkspaceEditor
                  fileId={activeFile.id}
                  filename={activeFile.name}
                  language={activeFile.language}
                  value={activeFile.content}
                  onChange={(content) => updateFile(activeFile.id, content)}
                  onRun={() => void executeCode()}
                />
              </Suspense>
            </ClientOnly>
          </div>

          <div className="h-56 shrink-0 border-t border-border bg-panel">
            <div className="flex h-9 items-center gap-4 border-b border-border px-4">
              <button type="button" onClick={() => setOutputTab("terminal")} className={cn("h-9 border-b-2 text-[11px] font-medium uppercase tracking-wider", outputTab === "terminal" ? "border-primary text-foreground" : "border-transparent text-muted-foreground")}>Terminal</button>
              <button type="button" onClick={() => setOutputTab("viewport")} className={cn("h-9 border-b-2 text-[11px] font-medium uppercase tracking-wider", outputTab === "viewport" ? "border-primary text-foreground" : "border-transparent text-muted-foreground")}>3D output</button>
            </div>
            <div className={cn("h-[calc(100%-2.25rem)]", outputTab !== "terminal" && "hidden")}>
              <ConsolePanel
                logs={logs}
                agents={agents}
                durationMs={durationMs}
                onClear={() => setLogs([])}
                onAskAgent={async (agent, prompt) => {
                  setLogs((current) => [...current, { id: `ask-${Date.now()}`, level: "system", text: `you> ${prompt}` }]);
                  await agent.ask(prompt);
                }}
              />
            </div>
            <div className={cn("h-[calc(100%-2.25rem)]", outputTab !== "viewport" && "hidden")}>
              <Viewport3D
                ref={viewportRef}
                active={has3D && outputTab === "viewport"}
                onRuntimeError={(message) => {
                  setIsRunning(false);
                  setOutputTab("terminal");
                  setLogs((current) => [...current, { id: `runtime-${Date.now()}`, level: "error", text: `Frame error: ${message}` }]);
                }}
              />
            </div>
          </div>
        </section>
      </div>

      <div className="flex h-7 shrink-0 items-center justify-between bg-primary px-3 font-mono text-[10px] text-primary-foreground">
        <span>Alther workspace</span>
        <div className="flex items-center gap-4">
          <span>{activeFile.language}</span>
          <span className="hidden sm:inline">Spaces: 2</span>
          <span>UTF-8</span>
          <span className="hidden sm:inline">Saved locally</span>
        </div>
      </div>
    </main>
  );
}
