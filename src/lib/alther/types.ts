export type TokenType =
  | "NUMBER"
  | "STRING"
  | "IDENT"
  | "KEYWORD"
  | "OP"
  | "LPAREN"
  | "RPAREN"
  | "LBRACE"
  | "RBRACE"
  | "LBRACKET"
  | "RBRACKET"
  | "COMMA"
  | "COLON"
  | "DOUBLE_COLON"
  | "DOT"
  | "SEMI"
  | "EOF";

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  col: number;
}

export type Expr =
  | { kind: "number"; value: number; line: number }
  | { kind: "string"; value: string; line: number }
  | { kind: "bool"; value: boolean; line: number }
  | { kind: "null"; line: number }
  | { kind: "ident"; name: string; line: number }
  | { kind: "unary"; op: string; expr: Expr; line: number }
  | { kind: "binary"; op: string; left: Expr; right: Expr; line: number }
  | { kind: "assign"; target: Expr; op: string; value: Expr; line: number }
  | { kind: "update"; target: Expr; op: "++" | "--"; prefix: boolean; line: number }
  | { kind: "call"; callee: Expr; args: Expr[]; line: number }
  | { kind: "member"; object: Expr; property: string; line: number }
  | { kind: "index"; object: Expr; index: Expr; line: number }
  | { kind: "array"; items: Expr[]; line: number }
  | { kind: "object"; entries: { key: string; value: Expr }[]; line: number }
  | { kind: "fn"; params: string[]; body: Stmt[]; line: number };

export type Stmt =
  | { kind: "var"; name: string; mutable: boolean; init: Expr | null; line: number }
  | { kind: "expr"; expr: Expr; line: number }
  | { kind: "block"; body: Stmt[]; line: number }
  | { kind: "if"; cond: Expr; thenBranch: Stmt[]; elseBranch: Stmt[] | null; line: number }
  | { kind: "while"; cond: Expr; body: Stmt[]; line: number }
  | { kind: "forIn"; name: string; iterable: Expr; body: Stmt[]; line: number }
  | { kind: "forC"; init: Stmt | null; cond: Expr | null; step: Expr | null; body: Stmt[]; line: number }
  | { kind: "fnDecl"; name: string; params: string[]; body: Stmt[]; line: number }
  | { kind: "classDecl"; name: string; methods: { name: string; params: string[]; body: Stmt[] }[]; line: number }
  | { kind: "return"; value: Expr | null; line: number }
  | { kind: "break"; line: number }
  | { kind: "continue"; line: number };

export type AltherValue =
  | number
  | string
  | boolean
  | null
  | AltherValue[]
  | AltherObject
  | AltherCallable;

export interface AltherObject {
  [key: string]: AltherValue;
}

export interface AltherCallable {
  __callable: true;
  name: string;
  call: (args: AltherValue[], line: number) => Promise<AltherValue> | AltherValue;
}

export interface ConsoleEntry {
  id: string;
  level: "log" | "ai" | "system" | "error";
  text: string;
  line?: number;
}

export interface WorldEntitySpec {
  id: string;
  shape: "cube" | "sphere" | "plane" | "cylinder" | "torus";
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  color: string;
  emissive: string;
  wireframe: boolean;
  visible: boolean;
}

export interface WorldAdapter {
  clear: () => void;
  setSky: (color: string) => void;
  setCamera: (x: number, y: number, z: number) => void;
  lookAt: (x: number, y: number, z: number) => void;
  setHud: (text: string) => void;
  addLight: (kind: string, x: number, y: number, z: number, color: string, intensity: number) => void;
  spawn: (spec: WorldEntitySpec) => void;
  update: (spec: WorldEntitySpec) => void;
  destroy: (id: string) => void;
  onFrame: (cb: (dt: number) => Promise<void>) => void;
  isKeyDown: (key: string) => boolean;
}

export interface RegisteredAgent {
  name: string;
  role: string;
  ask: (prompt: string) => Promise<string>;
}

export interface RunResult {
  ok: boolean;
  durationMs: number;
  has3D: boolean;
  agents: RegisteredAgent[];
  error?: { message: string; line?: number };
}