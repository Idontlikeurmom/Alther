import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, Download, Terminal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import logo from "@/assets/alther-orbital-logo.png.asset.json";
import { ALTHER_VERSION } from "@/lib/alther/cli-bundle";

const INSTALL_COMMAND = "irm https://alther-creative-code-forge.lovable.app/api/public/install-ps1 | iex";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Alther — Create anything. Code simply." },
      { name: "description", content: "Alther is a clean, expressive coding language for custom AI, 3D games, tools, and applications." },
      { property: "og:title", content: "Alther — Create anything. Code simply." },
      { property: "og:description", content: "One expressive language for custom AI, 3D games, tools, and applications." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const [copied, setCopied] = useState(false);

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_COMMAND);
      setCopied(true);
      toast.success("PowerShell command copied");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Select the command and copy it manually");
    }
  };

  return (
    <main className="ocean-hero relative flex min-h-[calc(100svh-4rem)] flex-col overflow-hidden">
      <div className="ocean-orbit ocean-orbit-one" aria-hidden="true" />
      <div className="ocean-orbit ocean-orbit-two" aria-hidden="true" />

      <section className="home-section relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-5 py-16 text-center sm:py-24">
        <div className="home-logo logo-aura mb-7 rounded-full">
          <img src={logo.url} alt="Alther orbital logo" className="h-32 w-32 object-contain sm:h-40 sm:w-40" />
        </div>
        <p className="home-kicker mb-4 font-mono text-xs uppercase tracking-[0.32em] text-primary">The Alther language</p>
        <h1 className="home-title font-display text-6xl font-semibold tracking-[-0.055em] text-foreground sm:text-8xl">Alther</h1>
        <p className="home-slogan mt-5 max-w-xl text-balance text-xl font-medium tracking-tight text-foreground/90 sm:text-2xl">
          Create anything. Code simply.
        </p>

        <div className="home-install mt-11 w-full max-w-2xl">
          <div className="mb-2.5 flex items-center justify-between px-1 text-left">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">Windows PowerShell</span>
            <span className="font-mono text-[11px] text-muted-foreground">v{ALTHER_VERSION}</span>
          </div>
          <div className="group flex items-center gap-3 rounded-xl border border-border bg-panel/80 p-2 pl-4 shadow-panel backdrop-blur-md">
            <Terminal className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap py-2 text-left font-mono text-xs text-foreground sm:text-sm">
              {INSTALL_COMMAND}
            </code>
            <button
              type="button"
              onClick={copyCommand}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Copy PowerShell install command"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <a
            href="/api/public/alther-cli"
            download="alther.mjs"
            className="mt-5 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-primary"
          >
            <Download className="h-4 w-4" />
            Download the standalone CLI
          </a>
        </div>
      </section>

      <footer className="relative z-10 pb-6 text-center font-mono text-[11px] text-muted-foreground/70">
        C++ structure <span className="mx-2 text-border">/</span> Python &amp; Lua simplicity
      </footer>
    </main>
  );
}
