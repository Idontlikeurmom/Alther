import { Link, useRouterState } from "@tanstack/react-router";
import { Braces, Github, Wrench } from "lucide-react";
import logo from "@/assets/alther-orbital-logo.png.asset.json";
import { ALTHER_VERSION } from "@/lib/alther/cli-bundle";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { to: "/editor" as const, label: "Editor", icon: Braces },
  { to: "/problems" as const, label: "Problems", icon: Wrench },
];

export function SiteHeader() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <header className="relative z-40 h-16 border-b border-border/80 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between px-4 sm:px-6">
        <Link to="/" className="group flex items-center gap-2.5" aria-label="Alther home">
          <img src={logo.url} alt="" className="h-8 w-8 object-contain transition-transform duration-300 group-hover:rotate-6" />
          <span className="font-display text-lg font-semibold tracking-tight text-foreground">Alther</span>
          <span className="hidden rounded-full border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">v{ALTHER_VERSION}</span>
        </Link>

        <nav className="flex items-center gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.to;
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors",
                  active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <a
            href="https://github.com/Idontlikeurmom/Alther"
            target="_blank"
            rel="noreferrer"
            aria-label="Alther on GitHub"
            className="ml-1 grid h-9 w-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground"
          >
            <Github className="h-4 w-4" />
          </a>
        </nav>
      </div>
    </header>
  );
}
