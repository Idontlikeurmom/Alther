import { createAINamespace } from "./ai-runtime";
import { tokenize } from "./lexer";
import { parse } from "./parser";
import type {
  AltherCallable,
  AltherObject,
  AltherValue,
  ConsoleEntry,
  Expr,
  RegisteredAgent,
  RunResult,
  Stmt,
  WorldAdapter,
  WorldEntitySpec,
} from "./types";

export class AltherRuntimeError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.name = "AltherRuntimeError";
    this.line = line;
  }
}

class ReturnSignal {
  value: AltherValue;
  constructor(value: AltherValue) {
    this.value = value;
  }
}
class BreakSignal {}
class ContinueSignal {}

class Env {
  private values = new Map<string, { value: AltherValue; mutable: boolean }>();
  constructor(private parent: Env | null = null) {}

  define(name: string, value: AltherValue, mutable = true) {
    this.values.set(name, { value, mutable });
  }

  get(name: string, line: number): AltherValue {
    const entry = this.values.get(name);
    if (entry) return entry.value;
    if (this.parent) return this.parent.get(name, line);
    throw new AltherRuntimeError(`Undefined identifier '${name}'`, line);
  }

  tryGet(name: string): AltherValue | undefined {
    const entry = this.values.get(name);
    if (entry) return entry.value;
    return this.parent?.tryGet(name);
  }

  assign(name: string, value: AltherValue, line: number) {
    const entry = this.values.get(name);
    if (entry) {
      if (!entry.mutable) throw new AltherRuntimeError(`Cannot reassign const '${name}'`, line);
      entry.value = value;
      return;
    }
    if (this.parent) {
      this.parent.assign(name, value, line);
      return;
    }
    // Lua/Python convenience: assigning an undeclared variable defines it in current scope
    this.values.set(name, { value, mutable: true });
  }
}

function isCallable(v: AltherValue | undefined): v is AltherCallable {
  return typeof v === "object" && v !== null && !Array.isArray(v) && "__callable" in v;
}

function isObject(v: AltherValue | undefined): v is AltherObject {
  return typeof v === "object" && v !== null && !Array.isArray(v) && !("__callable" in v);
}

function isTruthy(v: AltherValue): boolean {
  return Boolean(v);
}

export function formatAltherValue(v: AltherValue): string {
  if (v === null) return "null";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `[${v.map(formatAltherValue).join(", ")}]`;
  if (isCallable(v)) return `<fn ${v.name}>`;
  const pairs = Object.entries(v)
    .filter(([k, val]) => !k.startsWith("__") && !isCallable(val))
    .map(([k, val]) => `${k}: ${formatAltherValue(val)}`);
  return `{ ${pairs.join(", ")} }`;
}

export interface RunOptions {
  world?: WorldAdapter;
  onLog: (entry: ConsoleEntry) => void;
  maxSteps?: number;
}

export async function runAlther(source: string, options: RunOptions): Promise<RunResult> {
  const start = performance.now();
  const maxSteps = options.maxSteps ?? 250000;
  let steps = 0;
  let logCounter = 1;
  let has3D = false;
  const agents: RegisteredAgent[] = [];

  const pushLog = (level: ConsoleEntry["level"], text: string, line?: number) => {
    const entry: ConsoleEntry = { id: `log_${logCounter++}`, level, text };
    if (line !== undefined) entry.line = line;
    options.onLog(entry);
  };

  const tick = (line: number) => {
    steps++;
    if (steps > maxSteps) {
      throw new AltherRuntimeError("Execution limit exceeded (possible infinite loop)", line);
    }
  };

  const globalEnv = new Env();

  // Core built-in functions
  globalEnv.define("print", {
    __callable: true,
    name: "print",
    call: (args) => {
      pushLog("log", args.map(formatAltherValue).join(" "));
      return null;
    },
  });
  globalEnv.define("len", {
    __callable: true,
    name: "len",
    call: (args) => {
      const v = args[0];
      if (typeof v === "string" || Array.isArray(v)) return v.length;
      if (isObject(v)) return Object.keys(v).length;
      return 0;
    },
  });
  globalEnv.define("range", {
    __callable: true,
    name: "range",
    call: (args) => {
      const a = args.length === 1 ? 0 : Number(args[0] ?? 0);
      const b = args.length === 1 ? Number(args[0] ?? 0) : Number(args[1] ?? 0);
      const step = Number(args[2] ?? (a <= b ? 1 : -1));
      if (step === 0) return [];
      const out: number[] = [];
      if (step > 0) {
        for (let i = a; i < b && out.length < 10000; i += step) out.push(i);
      } else {
        for (let i = a; i > b && out.length < 10000; i += step) out.push(i);
      }
      return out;
    },
  });
  globalEnv.define("str", { __callable: true, name: "str", call: (a) => formatAltherValue(a[0] ?? null) });
  globalEnv.define("num", { __callable: true, name: "num", call: (a) => Number(a[0] ?? 0) });
  globalEnv.define("type", {
    __callable: true,
    name: "type",
    call: (a) => {
      const v = a[0];
      if (v === null || v === undefined) return "null";
      if (Array.isArray(v)) return "array";
      if (isCallable(v)) return "fn";
      return typeof v;
    },
  });

  // math namespace
  globalEnv.define("math", {
    PI: Math.PI,
    TAU: Math.PI * 2,
    sin: { __callable: true, name: "math::sin", call: (a) => Math.sin(Number(a[0] ?? 0)) },
    cos: { __callable: true, name: "math::cos", call: (a) => Math.cos(Number(a[0] ?? 0)) },
    sqrt: { __callable: true, name: "math::sqrt", call: (a) => Math.sqrt(Number(a[0] ?? 0)) },
    abs: { __callable: true, name: "math::abs", call: (a) => Math.abs(Number(a[0] ?? 0)) },
    floor: { __callable: true, name: "math::floor", call: (a) => Math.floor(Number(a[0] ?? 0)) },
    ceil: { __callable: true, name: "math::ceil", call: (a) => Math.ceil(Number(a[0] ?? 0)) },
    round: { __callable: true, name: "math::round", call: (a) => Math.round(Number(a[0] ?? 0)) },
    min: { __callable: true, name: "math::min", call: (a) => Math.min(...a.map(Number)) },
    max: { __callable: true, name: "math::max", call: (a) => Math.max(...a.map(Number)) },
    random: {
      __callable: true,
      name: "math::random",
      call: (a) => {
        if (a.length >= 2) {
          const lo = Number(a[0]);
          const hi = Number(a[1]);
          return lo + Math.random() * (hi - lo);
        }
        return Math.random();
      },
    },
    clamp: {
      __callable: true,
      name: "math::clamp",
      call: (a) => Math.min(Number(a[2] ?? 1), Math.max(Number(a[1] ?? 0), Number(a[0] ?? 0))),
    },
  });

  globalEnv.define("json", {
    stringify: { __callable: true, name: "json::stringify", call: (a) => JSON.stringify(a[0] ?? null) },
    parse: { __callable: true, name: "json::parse", call: (a) => JSON.parse(String(a[0] ?? "null")) as AltherValue },
  });

  globalEnv.define("time", {
    now: { __callable: true, name: "time::now", call: () => Date.now() },
  });

  // ai namespace
  globalEnv.define(
    "ai",
    createAINamespace(
      (text) => pushLog("ai", text),
      (ag) => agents.push(ag),
      formatAltherValue,
    ),
  );

  // input namespace
  globalEnv.define("input", {
    key: {
      __callable: true,
      name: "input::key",
      call: (a) => options.world?.isKeyDown(String(a[0] ?? "")) ?? false,
    },
  });

  // world 3D game engine namespace
  let entitySeq = 1;
  const entitySpecs = new Map<string, WorldEntitySpec>();

  function makeEntity(shape: WorldEntitySpec["shape"], rawCfg?: AltherValue): AltherObject {
    has3D = true;
    const cfg = isObject(rawCfg) ? rawCfg : {};
    const id = `ent_${entitySeq++}`;
    const spec: WorldEntitySpec = {
      id,
      shape,
      x: Number(cfg["x"] ?? 0),
      y: Number(cfg["y"] ?? 0),
      z: Number(cfg["z"] ?? 0),
      rx: Number(cfg["rx"] ?? 0),
      ry: Number(cfg["ry"] ?? 0),
      rz: Number(cfg["rz"] ?? 0),
      sx: Number(cfg["sx"] ?? cfg["size"] ?? 1),
      sy: Number(cfg["sy"] ?? cfg["size"] ?? 1),
      sz: Number(cfg["sz"] ?? cfg["size"] ?? 1),
      color: String(cfg["color"] ?? "#84f566"),
      emissive: String(cfg["emissive"] ?? "#000000"),
      wireframe: Boolean(cfg["wireframe"] ?? false),
      visible: cfg["visible"] === undefined ? true : Boolean(cfg["visible"]),
    };
    entitySpecs.set(id, spec);
    options.world?.spawn({ ...spec });

    const sync = () => options.world?.update({ ...spec });

    const handle: AltherObject = {
      __entityId: id,
      move: {
        __callable: true,
        name: "entity.move",
        call: (a) => {
          spec.x += Number(a[0] ?? 0);
          spec.y += Number(a[1] ?? 0);
          spec.z += Number(a[2] ?? 0);
          sync();
          return null;
        },
      },
      rotate: {
        __callable: true,
        name: "entity.rotate",
        call: (a) => {
          spec.rx += Number(a[0] ?? 0);
          spec.ry += Number(a[1] ?? 0);
          spec.rz += Number(a[2] ?? 0);
          sync();
          return null;
        },
      },
      distance_to: {
        __callable: true,
        name: "entity.distance_to",
        call: (a) => {
          const other = a[0];
          if (!isObject(other)) return Infinity;
          const dx = spec.x - Number(other["x"] ?? 0);
          const dy = spec.y - Number(other["y"] ?? 0);
          const dz = spec.z - Number(other["z"] ?? 0);
          return Math.sqrt(dx * dx + dy * dy + dz * dz);
        },
      },
      destroy: {
        __callable: true,
        name: "entity.destroy",
        call: () => {
          options.world?.destroy(id);
          entitySpecs.delete(id);
          return null;
        },
      },
    };

    const numProps = ["x", "y", "z", "rx", "ry", "rz", "sx", "sy", "sz"] as const;
    for (const p of numProps) {
      Object.defineProperty(handle, p, {
        enumerable: true,
        get: () => spec[p],
        set: (v: AltherValue) => {
          spec[p] = Number(v ?? 0);
          sync();
        },
      });
    }
    Object.defineProperty(handle, "color", {
      enumerable: true,
      get: () => spec.color,
      set: (v: AltherValue) => {
        spec.color = String(v ?? "#ffffff");
        sync();
      },
    });
    Object.defineProperty(handle, "visible", {
      enumerable: true,
      get: () => spec.visible,
      set: (v: AltherValue) => {
        spec.visible = Boolean(v);
        sync();
      },
    });

    return handle;
  }

  globalEnv.define("world", {
    clear: { __callable: true, name: "world::clear", call: () => { has3D = true; options.world?.clear(); return null; } },
    sky: { __callable: true, name: "world::sky", call: (a) => { has3D = true; options.world?.setSky(String(a[0] ?? "#0b111c")); return null; } },
    camera: {
      __callable: true,
      name: "world::camera",
      call: (a) => {
        has3D = true;
        options.world?.setCamera(Number(a[0] ?? 0), Number(a[1] ?? 5), Number(a[2] ?? 10));
        return null;
      },
    },
    look_at: {
      __callable: true,
      name: "world::look_at",
      call: (a) => {
        has3D = true;
        options.world?.lookAt(Number(a[0] ?? 0), Number(a[1] ?? 0), Number(a[2] ?? 0));
        return null;
      },
    },
    hud: { __callable: true, name: "world::hud", call: (a) => { has3D = true; options.world?.setHud(String(a[0] ?? "")); return null; } },
    light: {
      __callable: true,
      name: "world::light",
      call: (a) => {
        has3D = true;
        const cfg = isObject(a[0]) ? a[0] : {};
        options.world?.addLight(
          String(cfg["type"] ?? "point"),
          Number(cfg["x"] ?? 4),
          Number(cfg["y"] ?? 8),
          Number(cfg["z"] ?? 4),
          String(cfg["color"] ?? "#ffffff"),
          Number(cfg["intensity"] ?? 1.5),
        );
        return null;
      },
    },
    cube: { __callable: true, name: "world::cube", call: (a) => makeEntity("cube", a[0]) },
    sphere: { __callable: true, name: "world::sphere", call: (a) => makeEntity("sphere", a[0]) },
    plane: { __callable: true, name: "world::plane", call: (a) => makeEntity("plane", a[0]) },
    cylinder: { __callable: true, name: "world::cylinder", call: (a) => makeEntity("cylinder", a[0]) },
    torus: { __callable: true, name: "world::torus", call: (a) => makeEntity("torus", a[0]) },
    on_frame: {
      __callable: true,
      name: "world::on_frame",
      call: (a, line) => {
        has3D = true;
        const fn = a[0];
        if (!isCallable(fn)) throw new AltherRuntimeError("world::on_frame expects a function", line);
        options.world?.onFrame(async (dt) => {
          steps = 0; // reset step budget each animation frame
          await fn.call([dt], line);
        });
        return null;
      },
    },
  });

  function interpolate(str: string, env: Env): string {
    return str.replace(/\{([A-Za-z_][A-Za-z0-9_.]*)\}/g, (full, path: string) => {
      const parts = path.split(".");
      let cur: AltherValue | undefined = env.tryGet(parts[0]!);
      if (cur === undefined) return full;
      for (let i = 1; i < parts.length; i++) {
        if (isObject(cur)) cur = cur[parts[i]!];
        else return full;
      }
      return cur === undefined ? full : formatAltherValue(cur);
    });
  }

  function makeFn(name: string, params: string[], body: Stmt[], closure: Env): AltherCallable {
    return {
      __callable: true,
      name,
      call: async (args) => {
        const fnEnv = new Env(closure);
        for (let i = 0; i < params.length; i++) {
          fnEnv.define(params[i]!, args[i] ?? null);
        }
        try {
          await execBlock(body, fnEnv);
        } catch (sig) {
          if (sig instanceof ReturnSignal) return sig.value;
          throw sig;
        }
        return null;
      },
    };
  }

  async function execBlock(stmts: Stmt[], env: Env): Promise<void> {
    for (const s of stmts) {
      await execStmt(s, env);
    }
  }

  async function execStmt(stmt: Stmt, env: Env): Promise<void> {
    tick(stmt.line);
    switch (stmt.kind) {
      case "var": {
        const val = stmt.init ? await evalExpr(stmt.init, env) : null;
        env.define(stmt.name, val, stmt.mutable);
        return;
      }
      case "expr": {
        await evalExpr(stmt.expr, env);
        return;
      }
      case "block": {
        await execBlock(stmt.body, new Env(env));
        return;
      }
      case "if": {
        if (isTruthy(await evalExpr(stmt.cond, env))) {
          await execBlock(stmt.thenBranch, new Env(env));
        } else if (stmt.elseBranch) {
          await execBlock(stmt.elseBranch, new Env(env));
        }
        return;
      }
      case "while": {
        while (isTruthy(await evalExpr(stmt.cond, env))) {
          tick(stmt.line);
          try {
            await execBlock(stmt.body, new Env(env));
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        return;
      }
      case "forIn": {
        const iter = await evalExpr(stmt.iterable, env);
        const items: AltherValue[] = Array.isArray(iter)
          ? iter
          : typeof iter === "string"
            ? iter.split("")
            : [];
        for (const item of items) {
          tick(stmt.line);
          const loopEnv = new Env(env);
          loopEnv.define(stmt.name, item);
          try {
            await execBlock(stmt.body, loopEnv);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        return;
      }
      case "forC": {
        const loopEnv = new Env(env);
        if (stmt.init) await execStmt(stmt.init, loopEnv);
        while (stmt.cond === null || isTruthy(await evalExpr(stmt.cond, loopEnv))) {
          tick(stmt.line);
          try {
            await execBlock(stmt.body, new Env(loopEnv));
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) {
              if (stmt.step) await evalExpr(stmt.step, loopEnv);
              continue;
            }
            throw sig;
          }
          if (stmt.step) await evalExpr(stmt.step, loopEnv);
        }
        return;
      }
      case "fnDecl": {
        env.define(stmt.name, makeFn(stmt.name, stmt.params, stmt.body, env));
        return;
      }
      case "classDecl": {
        const ctor: AltherCallable = {
          __callable: true,
          name: stmt.name,
          call: async (args, line) => {
            const instance: AltherObject = { __type: stmt.name };
            for (const m of stmt.methods) {
              const mEnv = new Env(env);
              mEnv.define("self", instance);
              mEnv.define("this", instance);
              instance[m.name] = makeFn(`${stmt.name}.${m.name}`, m.params, m.body, mEnv);
            }
            const initFn = instance["init"] ?? instance[stmt.name];
            if (isCallable(initFn)) {
              await initFn.call(args, line);
            }
            return instance;
          },
        };
        env.define(stmt.name, ctor);
        return;
      }
      case "return": {
        const val = stmt.value ? await evalExpr(stmt.value, env) : null;
        throw new ReturnSignal(val);
      }
      case "break":
        throw new BreakSignal();
      case "continue":
        throw new ContinueSignal();
    }
  }

  async function evalMember(obj: AltherValue, prop: string): Promise<AltherValue> {
    if (Array.isArray(obj)) {
      if (prop === "len" || prop === "length") return obj.length;
      if (prop === "push") {
        return { __callable: true, name: "array.push", call: (a) => { obj.push(...a); return obj.length; } };
      }
      if (prop === "pop") {
        return { __callable: true, name: "array.pop", call: () => obj.pop() ?? null };
      }
      if (prop === "join") {
        return { __callable: true, name: "array.join", call: (a) => obj.map(formatAltherValue).join(String(a[0] ?? ", ")) };
      }
    }
    if (typeof obj === "string") {
      if (prop === "len" || prop === "length") return obj.length;
      if (prop === "upper") return { __callable: true, name: "str.upper", call: () => obj.toUpperCase() };
      if (prop === "lower") return { __callable: true, name: "str.lower", call: () => obj.toLowerCase() };
    }
    if (isObject(obj)) {
      return obj[prop] ?? null;
    }
    return null;
  }

  async function applyCompound(current: AltherValue, op: string, rhs: AltherValue): Promise<AltherValue> {
    if (op === "=") return rhs;
    if (op === "+=") return typeof current === "string" || typeof rhs === "string" ? formatAltherValue(current) + formatAltherValue(rhs) : Number(current) + Number(rhs);
    if (op === "-=") return Number(current) - Number(rhs);
    if (op === "*=") return Number(current) * Number(rhs);
    if (op === "/=") return Number(current) / Number(rhs);
    return rhs;
  }

  async function evalExpr(expr: Expr, env: Env): Promise<AltherValue> {
    tick(expr.line);
    switch (expr.kind) {
      case "number": return expr.value;
      case "bool": return expr.value;
      case "null": return null;
      case "string": return interpolate(expr.value, env);
      case "ident": return env.get(expr.name, expr.line);
      case "fn": return makeFn("anonymous", expr.params, expr.body, env);
      case "array": {
        const items: AltherValue[] = [];
        for (const it of expr.items) items.push(await evalExpr(it, env));
        return items;
      }
      case "object": {
        const obj: AltherObject = {};
        for (const e of expr.entries) obj[e.key] = await evalExpr(e.value, env);
        return obj;
      }
      case "unary": {
        const val = await evalExpr(expr.expr, env);
        if (expr.op === "-") return -Number(val);
        if (expr.op === "!") return !isTruthy(val);
        return val;
      }
      case "binary": {
        if (expr.op === "&&") {
          const l = await evalExpr(expr.left, env);
          return isTruthy(l) ? await evalExpr(expr.right, env) : l;
        }
        if (expr.op === "||") {
          const l = await evalExpr(expr.left, env);
          return isTruthy(l) ? l : await evalExpr(expr.right, env);
        }
        const l = await evalExpr(expr.left, env);
        const r = await evalExpr(expr.right, env);
        switch (expr.op) {
          case "+": return typeof l === "string" || typeof r === "string" ? formatAltherValue(l) + formatAltherValue(r) : Number(l) + Number(r);
          case "-": return Number(l) - Number(r);
          case "*": return Number(l) * Number(r);
          case "/": return Number(l) / Number(r);
          case "%": return Number(l) % Number(r);
          case "**": return Number(l) ** Number(r);
          case "==": return l === r;
          case "!=": return l !== r;
          case "<": return Number(l) < Number(r);
          case "<=": return Number(l) <= Number(r);
          case ">": return Number(l) > Number(r);
          case ">=": return Number(l) >= Number(r);
          default: return null;
        }
      }
      case "assign": {
        const rhs = await evalExpr(expr.value, env);
        if (expr.target.kind === "ident") {
          const cur = expr.op === "=" ? null : env.get(expr.target.name, expr.line);
          const next = await applyCompound(cur, expr.op, rhs);
          env.assign(expr.target.name, next, expr.line);
          return next;
        }
        if (expr.target.kind === "member") {
          const obj = await evalExpr(expr.target.object, env);
          if (!isObject(obj)) throw new AltherRuntimeError("Cannot set property on non-object", expr.line);
          const cur = obj[expr.target.property] ?? null;
          const next = await applyCompound(cur, expr.op, rhs);
          obj[expr.target.property] = next;
          return next;
        }
        if (expr.target.kind === "index") {
          const obj = await evalExpr(expr.target.object, env);
          const idx = await evalExpr(expr.target.index, env);
          if (Array.isArray(obj)) {
            const i = Number(idx);
            const next = await applyCompound(obj[i] ?? null, expr.op, rhs);
            obj[i] = next;
            return next;
          }
          if (isObject(obj)) {
            const k = String(idx);
            const next = await applyCompound(obj[k] ?? null, expr.op, rhs);
            obj[k] = next;
            return next;
          }
        }
        throw new AltherRuntimeError("Invalid assignment target", expr.line);
      }
      case "update": {
        const delta = expr.op === "++" ? 1 : -1;
        if (expr.target.kind === "ident") {
          const cur = Number(env.get(expr.target.name, expr.line));
          const next = cur + delta;
          env.assign(expr.target.name, next, expr.line);
          return expr.prefix ? next : cur;
        }
        if (expr.target.kind === "member") {
          const obj = await evalExpr(expr.target.object, env);
          if (!isObject(obj)) throw new AltherRuntimeError("Cannot update property on non-object", expr.line);
          const cur = Number(obj[expr.target.property] ?? 0);
          const next = cur + delta;
          obj[expr.target.property] = next;
          return expr.prefix ? next : cur;
        }
        throw new AltherRuntimeError("Invalid increment/decrement target", expr.line);
      }
      case "member": {
        const obj = await evalExpr(expr.object, env);
        return evalMember(obj, expr.property);
      }
      case "index": {
        const obj = await evalExpr(expr.object, env);
        const idx = await evalExpr(expr.index, env);
        if (Array.isArray(obj)) return obj[Number(idx)] ?? null;
        if (typeof obj === "string") return obj[Number(idx)] ?? null;
        if (isObject(obj)) return obj[String(idx)] ?? null;
        return null;
      }
      case "call": {
        const callee = await evalExpr(expr.callee, env);
        if (!isCallable(callee)) {
          throw new AltherRuntimeError(`Value '${formatAltherValue(callee)}' is not callable`, expr.line);
        }
        const args: AltherValue[] = [];
        for (const a of expr.args) args.push(await evalExpr(a, env));
        return callee.call(args, expr.line);
      }
    }
  }

  try {
    options.world?.clear();
    const tokens = tokenize(source);
    const ast = parse(tokens);
    await execBlock(ast, globalEnv);
    return {
      ok: true,
      durationMs: Number((performance.now() - start).toFixed(1)),
      has3D,
      agents,
    };
  } catch (err) {
    const line =
      err instanceof AltherRuntimeError || (err instanceof Error && "line" in err)
        ? (err as { line: number }).line
        : undefined;
    const message = err instanceof Error ? err.message : String(err);
    pushLog("error", line ? `Line ${line}: ${message}` : message, line);
    const errorObj: { message: string; line?: number } = { message };
    if (line !== undefined) errorObj.line = line;
    return {
      ok: false,
      durationMs: Number((performance.now() - start).toFixed(1)),
      has3D,
      agents,
      error: errorObj,
    };
  }
}