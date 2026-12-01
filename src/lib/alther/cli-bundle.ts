export const ALTHER_VERSION = "0.9.0";

export function generateInstallPs1(origin: string): string {
  const base = origin.replace(/\/$/, "");
  return `# Alther Programming Language Installer for Windows PowerShell (v${ALTHER_VERSION})
$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "  Installing Alther v${ALTHER_VERSION}..." -ForegroundColor Green

$InstallDir = Join-Path $env:USERPROFILE ".alther"
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

$RuntimePath = Join-Path $InstallDir "alther.mjs"
Invoke-WebRequest -Uri "${base}/api/public/alther-cli" -OutFile $RuntimePath -UseBasicParsing

$CmdShim = @"
@echo off
where bun >nul 2>nul
if %errorlevel%==0 (
  bun "%USERPROFILE%\\.alther\\alther.mjs" %*
) else (
  node "%USERPROFILE%\\.alther\\alther.mjs" %*
)
"@
Set-Content -Path (Join-Path $InstallDir "alther.cmd") -Value $CmdShim -Encoding ASCII

$PsShim = @"
if (Get-Command bun -ErrorAction SilentlyContinue) {
  & bun "$InstallDir\\alther.mjs" @args
} elseif (Get-Command node -ErrorAction SilentlyContinue) {
  & node "$InstallDir\\alther.mjs" @args
} else {
  Write-Error "Alther requires Node.js 18+ or Bun. Install from https://nodejs.org or https://bun.sh"
  exit 1
}
"@
Set-Content -Path (Join-Path $InstallDir "alther.ps1") -Value $PsShim -Encoding UTF8

$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (-not $UserPath) { $UserPath = "" }
if ($UserPath -notlike "*$InstallDir*") {
  $NewPath = if ($UserPath.Trim() -eq "") { $InstallDir } else { "$UserPath;$InstallDir" }
  [Environment]::SetEnvironmentVariable("Path", $NewPath, "User")
  $env:Path = "$env:Path;$InstallDir"
  Write-Host "  Added $InstallDir to your User PATH." -ForegroundColor Cyan
}

Write-Host ""
Write-Host "  Alther installed successfully!" -ForegroundColor Green
Write-Host "  Try: alther --version" -ForegroundColor Gray
Write-Host "       alther new my-game" -ForegroundColor Gray
Write-Host "       alther repl" -ForegroundColor Gray
Write-Host ""
`;
}

export function generateInstallSh(origin: string): string {
  const base = origin.replace(/\/$/, "");
  return `#!/usr/bin/env sh
set -e

echo ""
echo "  Installing Alther v${ALTHER_VERSION}..."
INSTALL_DIR="$HOME/.alther"
BIN_DIR="$HOME/.local/bin"
mkdir -p "$INSTALL_DIR" "$BIN_DIR"

curl -fsSL "${base}/api/public/alther-cli" -o "$INSTALL_DIR/alther.mjs"

cat << 'SHIM' > "$BIN_DIR/alther"
#!/usr/bin/env sh
if command -v bun >/dev/null 2>&1; then
  exec bun "$HOME/.alther/alther.mjs" "$@"
elif command -v node >/dev/null 2>&1; then
  exec node "$HOME/.alther/alther.mjs" "$@"
else
  echo "Alther requires Node.js 18+ or Bun." >&2
  exit 1
fi
SHIM

chmod +x "$BIN_DIR/alther"

echo "  Installed to $BIN_DIR/alther"
echo "  Make sure $BIN_DIR is in your PATH, then run:"
echo "    alther --version"
echo "    alther new my-game"
echo "    alther repl"
echo ""
`;
}

export function generateCliRuntimeJs(): string {
  return `#!/usr/bin/env node
// Alther Coding Language Runtime & CLI v${ALTHER_VERSION}
// Run: alther run <file.al> | alther build <file.al> | alther new <name> | alther repl
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const VERSION = "${ALTHER_VERSION}";
const KEYWORDS = new Set(["let","auto","var","const","int","float","str","bool","fn","func","void","if","else","elif","while","for","in","return","break","continue","class","struct","new","true","false","null","nil","and","or","not"]);
const VAR_KW = new Set(["let","auto","var","const","int","float","str","bool"]);
const TWO_OPS = new Set(["==","!=","<=",">=","&&","||","+=","-=","*=","/=","++","--","**","->"]);
const ONE_OPS = new Set(["+","-","*","/","%","=","!","<",">"]);
const ASSIGN_OPS = new Set(["=","+=","-=","*=","/="]);

function tokenize(src) {
  const out = []; let i = 0, line = 1;
  const peek = (o = 0) => src[i + o] || "";
  const adv = () => { const c = src[i++] || ""; if (c === "\\n") line++; return c; };
  while (i < src.length) {
    const c = peek();
    if (/\\s/.test(c)) { adv(); continue; }
    if ((c === "/" && peek(1) === "/") || c === "#") { while (i < src.length && peek() !== "\\n") adv(); continue; }
    if (c === "/" && peek(1) === "*") { adv(); adv(); while (i < src.length && !(peek() === "*" && peek(1) === "/")) adv(); adv(); adv(); continue; }
    const ln = line;
    if (/[0-9]/.test(c)) {
      let n = "", dot = false;
      while (i < src.length && (/[0-9]/.test(peek()) || (peek() === "." && !dot && /[0-9]/.test(peek(1))))) { if (peek() === ".") dot = true; n += adv(); }
      out.push({ t: "NUM", v: n, line: ln }); continue;
    }
    if (c === '"' || c === "'") {
      const q = adv(); let s = "";
      while (i < src.length && peek() !== q) { const ch = adv(); s += ch === "\\\\" ? (({ n: "\\n", t: "\\t" }[adv()]) || "") : ch; }
      adv(); out.push({ t: "STR", v: s, line: ln }); continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let id = ""; while (i < src.length && /[A-Za-z0-9_]/.test(peek())) id += adv();
      out.push({ t: KEYWORDS.has(id) ? "KW" : "ID", v: id, line: ln }); continue;
    }
    if (c === ":" && peek(1) === ":") { adv(); adv(); out.push({ t: "::", v: "::", line: ln }); continue; }
    if (TWO_OPS.has(c + peek(1))) { const v = adv() + adv(); out.push({ t: "OP", v, line: ln }); continue; }
    if ("(){}[],:.;".includes(c)) { adv(); out.push({ t: c, v: c, line: ln }); continue; }
    if (ONE_OPS.has(c)) { adv(); out.push({ t: "OP", v: c, line: ln }); continue; }
    throw new Error("Line " + ln + ": Unexpected character '" + c + "'");
  }
  out.push({ t: "EOF", v: "", line }); return out;
}

function parse(toks) {
  let p = 0;
  const pk = (o = 0) => toks[p + o] || toks[toks.length - 1];
  const adv = () => toks[p++] || toks[toks.length - 1];
  const mt = (t, v) => { if (pk().t !== t || (v !== undefined && pk().v !== v)) return false; p++; return true; };
  const ex = (t, v) => { if (pk().t !== t || (v !== undefined && pk().v !== v)) throw new Error("Line " + pk().line + ": Expected " + (v || t) + ", got " + pk().v); return adv(); };
  const skipSemi = () => { while (pk().t === ";") adv(); };
  const block = () => { ex("{"); const b = []; while (pk().t !== "}" && pk().t !== "EOF") { skipSemi(); if (pk().t === "}") break; b.push(stmt()); skipSemi(); } ex("}"); return b; };
  const params = () => { ex("("); const a = []; while (pk().t !== ")" && pk().t !== "EOF") { if (pk().t === "KW" && VAR_KW.has(pk().v) && pk(1).t === "ID") adv(); a.push(ex("ID").v); if (!mt(",")) break; } ex(")"); return a; };
  const varDecl = () => { const k = adv(); const n = ex("ID").v; const init = mt("OP", "=") ? expr() : null; return { k: "var", n, m: k.v !== "const", init, line: k.line }; };
  const fnDecl = () => { const k = adv(); const n = ex("ID").v; const ps = params(); if (mt("OP", "->")) adv(); return { k: "fn", n, ps, b: block(), line: k.line }; };
  const classDecl = () => { const k = adv(); const n = ex("ID").v; ex("{"); const ms = []; while (pk().t !== "}" && pk().t !== "EOF") { skipSemi(); if (pk().t === "}") break; if (pk().t === "KW" && ["fn","func","void"].includes(pk().v)) adv(); ms.push({ n: ex("ID").v, ps: params(), b: block() }); skipSemi(); } ex("}"); return { k: "class", n, ms, line: k.line }; };
  const ifStmt = () => { const k = adv(); const hp = mt("("); const c = expr(); if (hp) ex(")"); const th = block(); let el = null; if (pk().t === "KW" && pk().v === "elif") el = [ifStmt()]; else if (mt("KW", "else")) el = pk().t === "KW" && pk().v === "if" ? [ifStmt()] : block(); return { k: "if", c, th, el, line: k.line }; };
  const stmt = () => {
    const t = pk();
    if (t.t === "KW") {
      if (["fn","func","void"].includes(t.v) || (VAR_KW.has(t.v) && pk(1).t === "ID" && pk(2).t === "(")) return fnDecl();
      if (VAR_KW.has(t.v)) return varDecl();
      if (t.v === "class" || t.v === "struct") return classDecl();
      if (t.v === "if") return ifStmt();
      if (t.v === "while") { adv(); const hp = mt("("); const c = expr(); if (hp) ex(")"); return { k: "while", c, b: block(), line: t.line }; }
      if (t.v === "for") {
        adv(); const hp = mt("(");
        if ((pk().t === "ID" && pk(1).v === "in") || (VAR_KW.has(pk().v) && pk(1).t === "ID" && pk(2).v === "in")) {
          if (pk().t === "KW") adv(); const n = ex("ID").v; ex("KW", "in"); const it = expr(); if (hp) ex(")"); return { k: "forIn", n, it, b: block(), line: t.line };
        }
        const init = pk().t === ";" ? null : VAR_KW.has(pk().v) ? varDecl() : { k: "expr", e: expr() };
        ex(";"); const c = pk().t === ";" ? null : expr(); ex(";"); const s = pk().t === ")" || pk().t === "{" ? null : expr(); if (hp) ex(")");
        return { k: "forC", init, c, s, b: block(), line: t.line };
      }
      if (t.v === "return") { adv(); return { k: "ret", v: pk().t !== ";" && pk().t !== "}" && pk().line === t.line ? expr() : null }; }
      if (t.v === "break") { adv(); return { k: "brk" }; }
      if (t.v === "continue") { adv(); return { k: "cnt" }; }
    }
    return { k: "expr", e: expr(), line: t.line };
  };
  const expr = () => assign();
  const assign = () => { const l = orE(); if (pk().t === "OP" && ASSIGN_OPS.has(pk().v)) { const op = adv().v; return { k: "asg", l, op, r: assign() }; } return l; };
  const orE = () => { let l = andE(); while (pk().v === "||" || pk().v === "or") { adv(); l = { k: "bin", op: "||", l, r: andE() }; } return l; };
  const andE = () => { let l = eqE(); while (pk().v === "&&" || pk().v === "and") { adv(); l = { k: "bin", op: "&&", l, r: eqE() }; } return l; };
  const eqE = () => { let l = cmpE(); while (pk().v === "==" || pk().v === "!=") { const op = adv().v; l = { k: "bin", op, l, r: cmpE() }; } return l; };
  const cmpE = () => { let l = addE(); while (["<","<=",">",">="].includes(pk().v)) { const op = adv().v; l = { k: "bin", op, l, r: addE() }; } return l; };
  const addE = () => { let l = mulE(); while (pk().v === "+" || pk().v === "-") { const op = adv().v; l = { k: "bin", op, l, r: mulE() }; } return l; };
  const mulE = () => { let l = powE(); while (["*","/","%"].includes(pk().v)) { const op = adv().v; l = { k: "bin", op, l, r: powE() }; } return l; };
  const powE = () => { const l = unE(); if (pk().v === "**") { adv(); return { k: "bin", op: "**", l, r: powE() }; } return l; };
  const unE = () => {
    if (pk().v === "-" || pk().v === "!" || pk().v === "not") { const op = adv().v === "not" ? "!" : toks[p - 1].v; return { k: "un", op, e: unE() }; }
    if (pk().v === "++" || pk().v === "--") { const op = adv().v; return { k: "upd", op, e: postE(), pre: true }; }
    if (pk().v === "new") { adv(); return postE(); }
    return postE();
  };
  const postE = () => {
    let e = prim();
    while (true) {
      if (mt("(")) { const a = []; while (pk().t !== ")" && pk().t !== "EOF") { a.push(expr()); if (!mt(",")) break; } ex(")"); e = { k: "call", c: e, a }; }
      else if (mt(".") || mt("::")) { e = { k: "mem", o: e, p: adv().v }; }
      else if (mt("[")) { const i = expr(); ex("]"); e = { k: "idx", o: e, i }; }
      else if (pk().v === "++" || pk().v === "--") { e = { k: "upd", op: adv().v, e, pre: false }; }
      else break;
    }
    return e;
  };
  const prim = () => {
    const t = pk();
    if (t.t === "NUM") { adv(); return { k: "lit", v: Number(t.v) }; }
    if (t.t === "STR") { adv(); return { k: "str", v: t.v }; }
    if (t.v === "true" || t.v === "false") { adv(); return { k: "lit", v: t.v === "true" }; }
    if (t.v === "null" || t.v === "nil") { adv(); return { k: "lit", v: null }; }
    if (t.v === "fn" || t.v === "func") { adv(); return { k: "fnExpr", ps: params(), b: block() }; }
    if (t.t === "ID") { adv(); return { k: "id", n: t.v }; }
    if (mt("(")) { const e = expr(); ex(")"); return e; }
    if (mt("[")) { const a = []; while (pk().t !== "]" && pk().t !== "EOF") { a.push(expr()); if (!mt(",")) break; } ex("]"); return { k: "arr", a }; }
    if (mt("{")) { const es = []; while (pk().t !== "}" && pk().t !== "EOF") { const key = adv().v; ex(":"); es.push([key, expr()]); if (!mt(",")) break; } ex("}"); return { k: "obj", es }; }
    throw new Error("Line " + t.line + ": Unexpected token '" + t.v + "'");
  };
  const prog = []; while (pk().t !== "EOF") { skipSemi(); if (pk().t === "EOF") break; prog.push(stmt()); skipSemi(); } return prog;
}

class Env {
  constructor(parent = null) { this.p = parent; this.m = new Map(); }
  def(k, v) { this.m.set(k, v); }
  get(k) { if (this.m.has(k)) return this.m.get(k); if (this.p) return this.p.get(k); throw new Error("Undefined: " + k); }
  tryGet(k) { if (this.m.has(k)) return this.m.get(k); return this.p ? this.p.tryGet(k) : undefined; }
  set(k, v) { if (this.m.has(k)) { this.m.set(k, v); return; } if (this.p) { this.p.set(k, v); return; } this.m.set(k, v); }
}

const fmt = (v) => v === null ? "null" : Array.isArray(v) ? "[" + v.map(fmt).join(", ") + "]" : typeof v === "object" ? JSON.stringify(v) : String(v);

function createStdEnv() {
  const g = new Env();
  g.def("print", (...a) => { console.log(a.map(fmt).join(" ")); return null; });
  g.def("len", (x) => x?.length ?? Object.keys(x || {}).length);
  g.def("range", (a, b, s = 1) => { if (b === undefined) { b = a; a = 0; } const r = []; for (let i = a; i < b; i += s) r.push(i); return r; });
  g.def("math", { PI: Math.PI, sin: Math.sin, cos: Math.cos, sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, min: Math.min, max: Math.max, random: (a, b) => b === undefined ? Math.random() : a + Math.random() * (b - a), clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)) });
  g.def("json", { stringify: JSON.stringify, parse: JSON.parse });
  g.def("ai", {
    agent: (cfg = {}) => ({
      name: cfg.name || "AltherAI",
      async ask(prompt) {
        const key = process.env.ALTHER_AI_KEY || process.env.OPENAI_API_KEY;
        if (key) {
          const url = process.env.ALTHER_AI_URL || "https://api.openai.com/v1/chat/completions";
          const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify({ model: cfg.model || "gpt-4o-mini", messages: [{ role: "system", content: cfg.system || "You are an Alther AI agent." }, { role: "user", content: String(prompt) }] }) });
          const data = await res.json();
          const txt = data?.choices?.[0]?.message?.content || JSON.stringify(data);
          console.log("[" + (cfg.name || "AltherAI") + "] " + txt); return txt;
        }
        const tools = cfg.tools || {};
        const nums = (String(prompt).match(/-?\\d+(\\.\\d+)?/g) || []).map(Number);
        for (const [tn, fn] of Object.entries(tools)) {
          if (String(prompt).toLowerCase().includes(tn.toLowerCase()) && typeof fn === "function") {
            const out = await fn(...(nums.length ? nums : [prompt]));
            const msg = "[" + (cfg.name || "AltherAI") + " -> " + tn + "()] " + fmt(out);
            console.log(msg); return msg;
          }
        }
        const msg = "[" + (cfg.name || "AltherAI") + "] " + prompt + " (Set ALTHER_AI_KEY for live LLM completions)";
        console.log(msg); return msg;
      }
    })
  });
  g.def("world", {
    sky: () => null, camera: () => null, look_at: () => null, light: () => null, hud: (t) => console.log("[HUD]", t),
    cube: (c = {}) => ({ ...c, move() {}, rotate() {}, distance_to: () => 99 }),
    sphere: (c = {}) => ({ ...c, move() {}, rotate() {}, distance_to: () => 99 }),
    plane: (c = {}) => ({ ...c, move() {}, rotate() {}, distance_to: () => 99 }),
    cylinder: (c = {}) => ({ ...c, move() {}, rotate() {}, distance_to: () => 99 }),
    torus: (c = {}) => ({ ...c, move() {}, rotate() {}, distance_to: () => 99 }),
    on_frame: () => console.log("[world] 3D frame loop detected. Run 'alther build <file.al>' to launch the 3D WebGL app.")
  });
  g.def("input", { key: () => false });
  return g;
}

async function runSource(src, env = createStdEnv()) {
  const ast = parse(tokenize(src));
  const mkFn = (ps, b, cl) => async (...args) => {
    const fe = new Env(cl); ps.forEach((p, idx) => fe.def(p, args[idx] ?? null));
    try { await exec(b, fe); } catch (s) { if (s && s.__ret) return s.v; throw s; }
    return null;
  };
  async function exec(stmts, e) {
    for (const s of stmts) {
      if (s.k === "var") e.def(s.n, s.init ? await ev(s.init, e) : null);
      else if (s.k === "expr") await ev(s.e, e);
      else if (s.k === "fn") e.def(s.n, mkFn(s.ps, s.b, e));
      else if (s.k === "class") e.def(s.n, async (...args) => { const inst = {}; for (const m of s.ms) { const me = new Env(e); me.def("self", inst); me.def("this", inst); inst[m.n] = mkFn(m.ps, m.b, me); } if (inst.init) await inst.init(...args); return inst; });
      else if (s.k === "if") { if (await ev(s.c, e)) await exec(s.th, new Env(e)); else if (s.el) await exec(s.el, new Env(e)); }
      else if (s.k === "while") { while (await ev(s.c, e)) await exec(s.b, new Env(e)); }
      else if (s.k === "forIn") { for (const x of (await ev(s.it, e)) || []) { const le = new Env(e); le.def(s.n, x); await exec(s.b, le); } }
      else if (s.k === "forC") { const le = new Env(e); if (s.init) await exec([s.init], le); while (!s.c || await ev(s.c, le)) { await exec(s.b, new Env(le)); if (s.s) await ev(s.s, le); } }
      else if (s.k === "ret") throw { __ret: true, v: s.v ? await ev(s.v, e) : null };
    }
  }
  async function ev(n, e) {
    if (n.k === "lit") return n.v;
    if (n.k === "str") return n.v.replace(/\\{([A-Za-z_][A-Za-z0-9_.]*)\\}/g, (f, p) => { const parts = p.split("."); let c = e.tryGet(parts[0]); for (let i = 1; i < parts.length; i++) c = c?.[parts[i]]; return c === undefined ? f : fmt(c); });
    if (n.k === "id") return e.get(n.n);
    if (n.k === "fnExpr") return mkFn(n.ps, n.b, e);
    if (n.k === "arr") { const r = []; for (const x of n.a) r.push(await ev(x, e)); return r; }
    if (n.k === "obj") { const o = {}; for (const [k, v] of n.es) o[k] = await ev(v, e); return o; }
    if (n.k === "un") { const v = await ev(n.e, e); return n.op === "-" ? -v : !v; }
    if (n.k === "upd") { const d = n.op === "++" ? 1 : -1; const cur = Number(e.get(n.e.n)); e.set(n.e.n, cur + d); return n.pre ? cur + d : cur; }
    if (n.k === "bin") {
      const l = await ev(n.l, e); if (n.op === "&&") return l ? ev(n.r, e) : l; if (n.op === "||") return l ? l : ev(n.r, e);
      const r = await ev(n.r, e);
      const ops = { "+": () => l + r, "-": () => l - r, "*": () => l * r, "/": () => l / r, "%": () => l % r, "**": () => l ** r, "==": () => l === r, "!=": () => l !== r, "<": () => l < r, "<=": () => l <= r, ">": () => l > r, ">=": () => l >= r };
      return ops[n.op]();
    }
    if (n.k === "asg") {
      const r = await ev(n.r, e);
      const apply = (c) => n.op === "=" ? r : n.op === "+=" ? c + r : n.op === "-=" ? c - r : n.op === "*=" ? c * r : c / r;
      if (n.l.k === "id") { const v = apply(n.op === "=" ? 0 : e.get(n.l.n)); e.set(n.l.n, v); return v; }
      if (n.l.k === "mem") { const o = await ev(n.l.o, e); o[n.l.p] = apply(o[n.l.p]); return o[n.l.p]; }
    }
    if (n.k === "mem") { const o = await ev(n.o, e); const v = o?.[n.p]; return typeof v === "function" ? v.bind(o) : v; }
    if (n.k === "idx") { const o = await ev(n.o, e); return o?.[await ev(n.i, e)]; }
    if (n.k === "call") { const f = await ev(n.c, e); const a = []; for (const x of n.a) a.push(await ev(x, e)); return f(...a); }
    return null;
  }
  await exec(ast, env);
}

const [cmd, arg] = process.argv.slice(2);
if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
  console.log("Alther v" + VERSION + " — C++ power with Python/Lua simplicity\\n\\nCommands:\\n  alther run <file.al>    Run an Alther program\\n  alther new <project>    Create a starter Alther project\\n  alther repl             Launch interactive Alther shell\\n  alther --version        Show version");
} else if (cmd === "--version" || cmd === "-v") {
  console.log("alther " + VERSION);
} else if (cmd === "new") {
  const dir = arg || "alther-app";
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "main.al"), '// Welcome to Alther!\\nstruct Hero {\\n  fn init(name, power) { self.name = name; self.power = power; }\\n}\\nauto h = Hero("Nova", 95);\\nprint("Hero {h.name} ready with power {h.power}");\\n');
  console.log("Created Alther project in ./" + dir + "\\nRun: alther run " + dir + "/main.al");
} else if (cmd === "repl") {
  const env = createStdEnv();
  console.log("Alther v" + VERSION + " REPL (type 'exit' to quit)");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: "alther> " });
  rl.prompt();
  rl.on("line", async (line) => {
    if (line.trim() === "exit") { rl.close(); return; }
    try { if (line.trim()) await runSource(line, env); } catch (err) { console.error("Error:", err.message); }
    rl.prompt();
  });
} else if (cmd === "run" || cmd.endsWith(".al")) {
  const file = cmd === "run" ? arg : cmd;
  if (!file) { console.error("Usage: alther run <file.al>"); process.exit(1); }
  await runSource(fs.readFileSync(file, "utf8"));
} else {
  console.error("Unknown command: " + cmd + ". Run 'alther help'.");
  process.exit(1);
}
`;
}