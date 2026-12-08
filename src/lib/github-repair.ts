import { z } from "zod";
import { REPAIR_LANGUAGES, repairResultSchema } from "./repair";

export const GITHUB_REPO = { owner: "Idontlikeurmom", repo: "Alther" } as const;

const pathSchema = z
  .string()
  .trim()
  .min(1, "Choose a file from the repository.")
  .max(300)
  .regex(/^[a-zA-Z0-9_./ -]+$/, "That file path is not supported.")
  .refine((path) => !path.split("/").includes(".."), "That file path is not supported.");

export const githubFileSchema = z.object({ path: pathSchema });

export const githubRepairInputSchema = z.object({
  path: pathSchema,
  sha: z.string().regex(/^[a-f0-9]{40}$/),
  language: z.enum(REPAIR_LANGUAGES),
  code: z.string().min(1).max(60_000, "Choose a file under 60,000 characters."),
  request: z
    .string()
    .trim()
    .min(3, "Describe what should be added or what is wrong.")
    .max(8_000, "Keep the description under 8,000 characters."),
});

export const securityReviewSchema = z.object({
  verdict: z.enum(["safe", "unsafe"]),
  summary: z.string().min(1).max(800),
  risks: z
    .array(z.object({ severity: z.enum(["low", "medium", "high", "critical"]), title: z.string().max(160), detail: z.string().max(800) }))
    .max(12),
});

export type GithubRepairInput = z.infer<typeof githubRepairInputSchema>;
export type SecurityReview = z.infer<typeof securityReviewSchema>;
export type RepoFile = { path: string; size: number };

export type GithubRepairResponse =
  | { ok: true; result: z.infer<typeof repairResultSchema>; review: SecurityReview; published: { url: string; branch: string; number: number } | null; blockedReason: string | null }
  | { ok: false; error: string };

/** Paths a public fix must never touch: CI, secrets and dependency manifests. */
export function isProtectedPath(path: string): boolean {
  const p = path.toLowerCase();
  return (
    p.startsWith(".github/") ||
    p.startsWith(".git/") ||
    /(^|\/)\.env(\.|$)/.test(p) ||
    /(^|\/)(package\.json|package-lock\.json|bun\.lockb?|yarn\.lock|pnpm-lock\.yaml|wrangler\.(toml|jsonc?))$/.test(p)
  );
}

const DANGEROUS_PATTERNS: Array<{ title: string; pattern: RegExp }> = [
  { title: "Dynamic code execution", pattern: /\beval\s*\(|new\s+Function\s*\(|\bInvoke-Expression\b|\biex\s*[(\s]/i },
  { title: "Shell or process execution", pattern: /child_process|\bexecSync\s*\(|\bspawn\s*\(|os\.system\s*\(|subprocess\.|Start-Process\b/i },
  { title: "Download piped into a shell", pattern: /(curl|wget|iwr|Invoke-WebRequest)[^\n]*\|\s*(sh|bash|iex|pwsh|powershell)/i },
  { title: "Destructive file command", pattern: /rm\s+-rf\s+[/~]|Remove-Item[^\n]*-Recurse[^\n]*[A-Z]:\\|format\s+[a-z]:/i },
  { title: "Embedded private key or token", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bsk-[A-Za-z0-9]{20,}\b/ },
  { title: "Obfuscated payload", pattern: /atob\s*\(\s*["'][A-Za-z0-9+/=]{200,}|[A-Za-z0-9+/=]{600,}/ },
  { title: "Crypto miner", pattern: /coinhive|cryptonight|xmrig|stratum\+tcp/i },
];

/** Deterministic scan of lines the fix adds; any hit blocks publishing. */
export function scanAddedCode(original: string, fixed: string): string[] {
  const before = new Set(original.split("\n").map((line) => line.trim()));
  const added = fixed
    .split("\n")
    .filter((line) => !before.has(line.trim()))
    .join("\n");
  return DANGEROUS_PATTERNS.filter(({ pattern }) => pattern.test(added)).map(({ title }) => title);
}

export function languageForPath(path: string): (typeof REPAIR_LANGUAGES)[number] | null {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, (typeof REPAIR_LANGUAGES)[number]> = {
    al: "Alther", js: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", jsx: "JavaScript", ts: "TypeScript", tsx: "TypeScript",
    py: "Python", cpp: "C++", cc: "C++", hpp: "C++", h: "C++", html: "HTML", css: "CSS", json: "JSON", lua: "Lua",
  };
  return map[ext] ?? null;
}
