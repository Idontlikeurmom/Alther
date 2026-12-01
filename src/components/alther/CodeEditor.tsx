import { Download, Play, RotateCcw, Square } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import type { AltherExample } from "@/lib/alther/examples";

interface CodeEditorProps {
  code: string;
  onChange: (value: string) => void;
  examples: AltherExample[];
  activeExampleId: string;
  onSelectExample: (example: AltherExample) => void;
  onRun: () => void;
  onStop: () => void;
  onReset: () => void;
  isRunning: boolean;
  filename: string;
}

export function CodeEditor({
  code,
  onChange,
  examples,
  activeExampleId,
  onSelectExample,
  onRun,
  onStop,
  onReset,
  isRunning,
  filename,
}: CodeEditorProps) {
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const lineCount = Math.max(code.split("\n").length, 1);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      onRun();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = code.slice(0, start) + "  " + code.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="alther-panel flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-elevated/60 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {examples.map((ex) => {
            const selected = ex.id === activeExampleId;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => onSelectExample(ex)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selected
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                {ex.title}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={onReset} title="Reset example" className="h-8 px-2 text-muted-foreground">
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" onClick={handleDownload} title={`Download ${filename}`} className="h-8 px-2 text-muted-foreground">
            <Download className="h-3.5 w-3.5" />
          </Button>
          {isRunning && (
            <Button size="sm" variant="secondary" onClick={onStop} className="h-8 gap-1.5 px-2.5 text-xs">
              <Square className="h-3 w-3" />
              Stop
            </Button>
          )}
          <Button size="sm" onClick={onRun} className="h-8 gap-1.5 px-3 text-xs font-semibold">
            <Play className="h-3.5 w-3.5" />
            Run
          </Button>
        </div>
      </div>

      <div className="relative flex h-[480px] lg:h-[540px] overflow-hidden bg-background/70">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-11 shrink-0 select-none overflow-hidden border-r border-border bg-surface/50 py-3 pr-2.5 text-right font-mono text-xs leading-6 text-muted-foreground/60"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i + 1}>{i + 1}</div>
          ))}
        </div>
        <textarea
          value={code}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={(e) => {
            if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
          }}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          aria-label="Alther source code editor"
          className="alther-code h-full w-full flex-1 resize-none overflow-auto whitespace-pre bg-transparent p-3 text-xs leading-6 text-foreground outline-none"
        />
      </div>

      <div className="flex items-center justify-between border-t border-border bg-surface/60 px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
        <span>{filename}</span>
        <span>Ctrl/Cmd + Enter to run</span>
      </div>
    </div>
  );
}