import { GITHUB_REPO } from "./github-repair";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/github";

export async function github<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const githubKey = process.env["GITHUB_API_KEY"];
  if (!lovableKey || !githubKey) throw new Error("GitHub connection is not configured");
  const response = await fetch(`${GATEWAY_URL}/${path}`, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": githubKey,
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  if (!response.ok) {
    const text = await response.text();
    console.error(`GitHub request failed [${response.status}] ${path}: ${text.slice(0, 500)}`);
    throw new Error(`GitHub request failed [${response.status}]`);
  }
  return (await response.json()) as T;
}

export const repoPath = `repos/${GITHUB_REPO.owner}/${GITHUB_REPO.repo}`;

export function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(value: string): string {
  const binary = atob(value.replace(/\n/g, ""));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}
