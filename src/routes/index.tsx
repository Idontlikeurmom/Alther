import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, Terminal } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CodeEditor } from "@/components/alther/CodeEditor";
import { ConsolePanel } from "@/components/alther/ConsolePanel";
import { InstallSection } from "@/components/alther/InstallSection";
import { LanguageDocs } from "@/components/alther/LanguageDocs";
import { Viewport3D, type Viewport3DHandle } from "@/components/alther/Viewport3D";
import { ALTHER_VERSION } from "@/lib/alther/cli-bundle";
import { ALTHER_EXAMPLES, type AltherExample } from "@/lib/alther/examples";
import { runAlther } from "@/lib/alther/interpreter";
import type { ConsoleEntry, RegisteredAgent } from "@/lib/alther/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Alther — Coding Language for Custom AI, 3D Games & Apps" },
      {
        name: "description",
        content:
          "Install Alther via PowerShell or terminal and write 3D games, custom AI agents, and apps with C++ power and Python/Lua simplicity.",
      },
      { property: "og:title", content: "Alther — Coding Language for Custom AI, 3D Games & Apps" },
      {
        property: "og:description",
        content:
          "Install Alther via PowerShell or terminal and write 3D games, custom AI agents, and apps with C++ power and Python/Lua simplicity.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AltherStudio,
});

function AltherStudio() {
  const defaultExample = ALTHER_EXAMPLES[0]!;
  const [activeExample, setActiveExample] = useState<AltherExample>(defaultExample);
  const [code, setCode] = useState<string>(defaultExample.code);
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);
  const [agents, setAgents] = useState<RegisteredAgent[]>([]);
  const [has3D, setHas3D] = useState<boolean>(true);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [origin, setOrigin] = useState<string>("");
  const [copiedTop, setCopiedTop] = useState(false);

  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const bootedRef = useRef(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const executeCode = useCallback(async (source: string) => {
    viewportRef.current?.stopLoop();
    const collected: ConsoleEntry[] = [];
    setLogs([]);
    setAgents([]);
    setIsRunning(true);

    const worldAdapter = viewportRef.current?.adapter;
    const result = await runAlther(source, {
      ...(worldAdapter ? { world: worldAdapter } : {}),
      onLog: (entry) => {
        collected.push(entry);
        setLogs([...collected]);
      },
    });

    setDurationMs(result.durationMs);
    setHas3D(result.has3D);
    setAgents(result.agents);
    if (!result.has3D || !result.ok) {
      setIsRunning(false);
    }
  }, []);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const timer = setTimeout(() => {
      void executeCode(defaultExample.code);
    }, 120);
    return () => clearTimeout(timer);
  }, [defaultExample.code, executeCode]);

  const handleSelectExample = (ex: AltherExample) => {
    setActiveExample(ex);
    setCode(ex.code);
    void executeCode(ex.code);
  };

  const handleStop = () => {
    viewportRef.current?.stopLoop();
    setIsRunning(false);
    setLogs((prev) => [
      ...prev,
      { id: `stop_${Date.now()}`, level: "system", text: "Execution stopped." },
    ]);
  };

  const handleAskAgent = async (agent: RegisteredAgent, prompt: string) => {
    setLogs((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, level: "system", text: `you> ${prompt}` },
    ]);
    await agent.ask(prompt);
  };

  const psCommand = `irm ${origin || "https://your-alther-app.lovable.app"}/api/public/install-ps1 | iex`;

  const copyQuickInstall = async () => {
    try {
      await navigator.clipboard.writeText(psCommand);
      setCopiedTop(true);
      toast.success("PowerShell install command copied");
      setTimeout(() => setCopiedTop(false), 1800);
    } catch {
      toast.error("Select and copy the command manually");
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-surface/80 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary font-display text-sm font-bold text-primary-foreground">
              Al
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold tracking-tight">Alther</span>
                <span className="font-mono text-xs text-muted-foreground">v{ALTHER_VERSION}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyQuickInstall}
              title="Copy Windows PowerShell install command"
              className="flex max-w-full items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 font-mono text-xs text-primary transition-colors hover:border-primary/60"
            >
              <Terminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate max-w-[220px] sm:max-w-[340px]">{psCommand}</span>
              {copiedTop ? <Check className="h-3.5 w-3.5 shrink-0 text-signal-ok" /> : <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
            </button>
            <nav className="hidden items-center gap-4 pl-2 text-xs font-medium text-muted-foreground md:flex">
              <a href="#install" className="transition-colors hover:text-foreground">Install CLI</a>
              <a href="#reference" className="transition-colors hover:text-foreground">Syntax</a>
            </nav>
          </div>
        </div>
      </header>

      <main>
        <section className="alther-grid-bg border-b border-border py-6 sm:py-8">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-primary">
                  C++ Power • Python &amp; Lua Simplicity
                </p>
                <h1 className="mt-1 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  Build 3D games, custom AI, and apps in Alther.
                </h1>
              </div>
              <p className="max-w-md text-xs text-muted-foreground sm:text-right">
                Run live in this studio with a built-in 3D engine &amp; AI runtime, or install via PowerShell to code in your terminal.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <CodeEditor
                  code={code}
                  onChange={setCode}
                  examples={ALTHER_EXAMPLES}
                  activeExampleId={activeExample.id}
                  onSelectExample={handleSelectExample}
                  onRun={() => void executeCode(code)}
                  onStop={handleStop}
                  onReset={() => {
                    setCode(activeExample.code);
                    void executeCode(activeExample.code);
                  }}
                  isRunning={isRunning}
                  filename={activeExample.filename}
                />
              </div>

              <div className="flex flex-col gap-4 lg:col-span-5">
                <div className="alther-panel flex flex-col overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border bg-surface-elevated/60 px-3 py-2">
                    <span className="font-mono text-xs font-medium text-signal-3d">3D Engine Viewport</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {has3D ? "Live WebGL" : "Idle"}
                    </span>
                  </div>
                  <div className="h-[290px]">
                    <Viewport3D
                      ref={viewportRef}
                      active={has3D}
                      onRuntimeError={(message) => {
                        setIsRunning(false);
                        setLogs((prev) => [
                          ...prev,
                          { id: `rt_${Date.now()}`, level: "error", text: `Frame error: ${message}` },
                        ]);
                      }}
                    />
                  </div>
                </div>

                <div className="alther-panel h-[258px] overflow-hidden">
                  <ConsolePanel
                    logs={logs}
                    agents={agents}
                    durationMs={durationMs}
                    onClear={() => setLogs([])}
                    onAskAgent={handleAskAgent}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <InstallSection />
        <LanguageDocs />
      </main>
    </div>
  );
}
