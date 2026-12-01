import { Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ConsoleEntry, RegisteredAgent } from "@/lib/alther/types";

interface ConsolePanelProps {
  logs: ConsoleEntry[];
  agents: RegisteredAgent[];
  durationMs: number | null;
  onClear: () => void;
  onAskAgent: (agent: RegisteredAgent, prompt: string) => Promise<void>;
}

export function ConsolePanel({ logs, agents, durationMs, onClear, onAskAgent }: ConsolePanelProps) {
  const [prompt, setPrompt] = useState("");
  const [sending, setSending] = useState(false);
  const primaryAgent = agents[0];

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || !primaryAgent || sending) return;
    setSending(true);
    setPrompt("");
    try {
      await onAskAgent(primaryAgent, text);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-full min-h-[190px] flex-col">
      <div className="flex items-center justify-between border-b border-border bg-surface-elevated/50 px-3 py-1.5">
        <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
          <span>Terminal Output</span>
          {durationMs !== null && <span className="text-signal-ok">{durationMs} ms</span>}
        </div>
        <Button size="sm" variant="ghost" onClick={onClear} className="h-6 px-2 text-xs text-muted-foreground">
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-3 font-mono text-xs leading-5">
        {logs.length === 0 ? (
          <p className="text-muted-foreground/70">Run an Alther program to inspect stdout, AI agent replies, and errors.</p>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              className={
                entry.level === "error"
                  ? "text-destructive"
                  : entry.level === "ai"
                    ? "text-signal-ai"
                    : entry.level === "system"
                      ? "text-muted-foreground"
                      : "text-foreground"
              }
            >
              <span className="mr-2 select-none opacity-50">
                {entry.level === "error" ? "err" : entry.level === "ai" ? "ai>" : "out"}
              </span>
              <span className="whitespace-pre-wrap break-words">{entry.text}</span>
            </div>
          ))
        )}
      </div>

      {primaryAgent && (
        <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border bg-surface-elevated/40 p-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`Ask ${primaryAgent.name} (${primaryAgent.role})... e.g. "calc_dps 60 3"`}
            className="h-8 flex-1 rounded-md border border-input bg-background px-2.5 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <Button type="submit" size="sm" disabled={sending || !prompt.trim()} className="h-8 gap-1 px-2.5 text-xs">
            <Send className="h-3 w-3" />
            Ask
          </Button>
        </form>
      )}
    </div>
  );
}