import { Check, Copy, Download, Terminal } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ALTHER_VERSION } from "@/lib/alther/cli-bundle";

type Platform = "powershell" | "unix";

export function InstallSection() {
  const [platform, setPlatform] = useState<Platform>("powershell");
  const [origin, setOrigin] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const base = origin || "https://your-alther-app.lovable.app";
  const command =
    platform === "powershell"
      ? `irm ${base}/api/public/install-ps1 | iex`
      : `curl -fsSL ${base}/api/public/install-sh | sh`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      toast.success("Install command copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy automatically — select and copy the command");
    }
  };

  const cliCommands = [
    { cmd: "alther --version", desc: "Verify Alther is on your PATH" },
    { cmd: "alther new my-project", desc: "Scaffold a starter Alther project" },
    { cmd: "alther run main.al", desc: "Execute any .al file in your terminal" },
    { cmd: "alther repl", desc: "Start an interactive Alther prompt" },
  ];

  return (
    <section id="install" className="border-t border-border bg-surface/40 py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Install via PowerShell or Terminal
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
              Installs the standalone Alther v{ALTHER_VERSION} CLI into your user directory and registers the{" "}
              <code className="text-foreground">alther</code> command. Requires Node.js 18+ or Bun.
            </p>
          </div>
          <a
            href="/api/public/alther-cli"
            download="alther.mjs"
            className="inline-flex h-9 items-center gap-2 self-start rounded-md border border-border bg-secondary px-3.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent"
          >
            <Download className="h-3.5 w-3.5" />
            Download alther.mjs directly
          </a>
        </div>

        <div className="mt-6 alther-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-surface-elevated/60 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPlatform("powershell")}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  platform === "powershell"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Windows PowerShell
              </button>
              <button
                type="button"
                onClick={() => setPlatform("unix")}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  platform === "unix"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                macOS / Linux
              </button>
            </div>
            <Button size="sm" variant="ghost" onClick={handleCopy} className="h-7 gap-1.5 px-2.5 text-xs">
              {copied ? <Check className="h-3.5 w-3.5 text-signal-ok" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>

          <div className="flex items-center gap-3 overflow-x-auto bg-background/80 px-4 py-4 font-mono text-sm text-primary">
            <Terminal className="h-4 w-4 shrink-0 text-muted-foreground" />
            <code className="whitespace-nowrap">{command}</code>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cliCommands.map((item) => (
            <div key={item.cmd} className="alther-code-block p-3.5">
              <div className="text-xs font-medium text-primary">{item.cmd}</div>
              <p className="mt-1.5 font-sans text-xs text-muted-foreground">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}