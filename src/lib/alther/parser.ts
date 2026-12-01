import { AltherSyntaxError } from "./lexer";
import type { Expr, Stmt, Token } from "./types";

const VAR_KEYWORDS = new Set(["let", "auto", "var", "const", "int", "float", "str", "bool"]);
const ASSIGN_OPS = new Set(["=", "+=", "-=", "*=", "/="]);

export function parse(tokens: Token[]): Stmt[] {
  let pos = 0;

  const peek = (offset = 0): Token => tokens[pos + offset] ?? tokens[tokens.length - 1]!;
  const advance = (): Token => tokens[pos++] ?? tokens[tokens.length - 1]!;
  const match = (type: Token["type"], value?: string): boolean => {
    const t = peek();
    if (t.type !== type) return false;
    if (value !== undefined && t.value !== value) return false;
    pos++;
    return true;
  };
  const expect = (type: Token["type"], value?: string): Token => {
    const t = peek();
    if (t.type !== type || (value !== undefined && t.value !== value)) {
      throw new AltherSyntaxError(
        `Expected ${value ?? type}, got '${t.value || t.type}'`,
        t.line,
      );
    }
    return advance();
  };
  const skipSemi = () => {
    while (peek().type === "SEMI") advance();
  };

  function parseBlock(): Stmt[] {
    expect("LBRACE");
    const body: Stmt[] = [];
    while (peek().type !== "RBRACE" && peek().type !== "EOF") {
      skipSemi();
      if (peek().type === "RBRACE" || peek().type === "EOF") break;
      body.push(parseStmt());
      skipSemi();
    }
    expect("RBRACE");
    return body;
  }

  function parseParams(): string[] {
    expect("LPAREN");
    const params: string[] = [];
    while (peek().type !== "RPAREN" && peek().type !== "EOF") {
      // Allow optional C++ type prefix on parameter: fn add(int a, int b)
      if (peek().type === "KEYWORD" && VAR_KEYWORDS.has(peek().value) && peek(1).type === "IDENT") {
        advance();
      }
      params.push(expect("IDENT").value);
      if (!match("COMMA")) break;
    }
    expect("RPAREN");
    return params;
  }

  function parseVarDecl(requireSemi = false): Stmt {
    const kw = advance();
    const name = expect("IDENT").value;
    let init: Expr | null = null;
    if (match("OP", "=")) {
      init = parseExpr();
    }
    if (requireSemi) match("SEMI");
    return { kind: "var", name, mutable: kw.value !== "const", init, line: kw.line };
  }

  function parseFnDecl(): Stmt {
    const kw = advance();
    const name = expect("IDENT").value;
    const params = parseParams();
    if (match("OP", "->")) {
      // Optional return type annotation like fn add(a, b) -> int
      advance();
    }
    const body = parseBlock();
    return { kind: "fnDecl", name, params, body, line: kw.line };
  }

  function parseClassDecl(): Stmt {
    const kw = advance();
    const name = expect("IDENT").value;
    expect("LBRACE");
    const methods: { name: string; params: string[]; body: Stmt[] }[] = [];
    while (peek().type !== "RBRACE" && peek().type !== "EOF") {
      skipSemi();
      if (peek().type === "RBRACE") break;
      if (peek().type === "KEYWORD" && (peek().value === "fn" || peek().value === "func" || peek().value === "void")) {
        advance();
      }
      const mName = expect("IDENT").value;
      const params = parseParams();
      const body = parseBlock();
      methods.push({ name: mName, params, body });
      skipSemi();
    }
    expect("RBRACE");
    return { kind: "classDecl", name, methods, line: kw.line };
  }

  function parseIf(): Stmt {
    const kw = advance();
    const hasParen = match("LPAREN");
    const cond = parseExpr();
    if (hasParen) expect("RPAREN");
    const thenBranch = parseBlock();
    let elseBranch: Stmt[] | null = null;
    if (peek().type === "KEYWORD" && peek().value === "elif") {
      elseBranch = [parseIf()];
    } else if (match("KEYWORD", "else")) {
      if (peek().type === "KEYWORD" && peek().value === "if") {
        elseBranch = [parseIf()];
      } else {
        elseBranch = parseBlock();
      }
    }
    return { kind: "if", cond, thenBranch, elseBranch, line: kw.line };
  }

  function parseWhile(): Stmt {
    const kw = advance();
    const hasParen = match("LPAREN");
    const cond = parseExpr();
    if (hasParen) expect("RPAREN");
    const body = parseBlock();
    return { kind: "while", cond, body, line: kw.line };
  }

  function parseFor(): Stmt {
    const kw = advance();
    const hasParen = match("LPAREN");

    // Check Python/Lua-style: for x in iterable { ... } or for (x in iterable) { ... }
    const isForIn =
      (peek().type === "IDENT" && peek(1).type === "KEYWORD" && peek(1).value === "in") ||
      (peek().type === "KEYWORD" &&
        VAR_KEYWORDS.has(peek().value) &&
        peek(1).type === "IDENT" &&
        peek(2).type === "KEYWORD" &&
        peek(2).value === "in");

    if (isForIn) {
      if (peek().type === "KEYWORD") advance();
      const name = expect("IDENT").value;
      expect("KEYWORD", "in");
      const iterable = parseExpr();
      if (hasParen) expect("RPAREN");
      const body = parseBlock();
      return { kind: "forIn", name, iterable, body, line: kw.line };
    }

    // C++-style: for (int i = 0; i < 10; i++) { ... }
    let init: Stmt | null = null;
    if (peek().type !== "SEMI") {
      if (peek().type === "KEYWORD" && VAR_KEYWORDS.has(peek().value)) {
        init = parseVarDecl(false);
      } else {
        const e = parseExpr();
        init = { kind: "expr", expr: e, line: e.line };
      }
    }
    expect("SEMI");
    let cond: Expr | null = null;
    if (peek().type !== "SEMI") cond = parseExpr();
    expect("SEMI");
    let step: Expr | null = null;
    if (peek().type !== "RPAREN" && peek().type !== "LBRACE") step = parseExpr();
    if (hasParen) expect("RPAREN");
    const body = parseBlock();
    return { kind: "forC", init, cond, step, body, line: kw.line };
  }

  function parseStmt(): Stmt {
    const t = peek();
    if (t.type === "KEYWORD") {
      if (t.value === "fn" || t.value === "func" || t.value === "void") {
        return parseFnDecl();
      }
      // C++ style typed function: int add(a, b) { ... }
      if (
        VAR_KEYWORDS.has(t.value) &&
        peek(1).type === "IDENT" &&
        peek(2).type === "LPAREN"
      ) {
        return parseFnDecl();
      }
      if (VAR_KEYWORDS.has(t.value)) return parseVarDecl();
      if (t.value === "class" || t.value === "struct") return parseClassDecl();
      if (t.value === "if") return parseIf();
      if (t.value === "while") return parseWhile();
      if (t.value === "for") return parseFor();
      if (t.value === "return") {
        advance();
        let value: Expr | null = null;
        if (peek().type !== "SEMI" && peek().type !== "RBRACE" && peek().type !== "EOF" && peek().line === t.line) {
          value = parseExpr();
        }
        return { kind: "return", value, line: t.line };
      }
      if (t.value === "break") { advance(); return { kind: "break", line: t.line }; }
      if (t.value === "continue") { advance(); return { kind: "continue", line: t.line }; }
    }
    if (t.type === "LBRACE") {
      return { kind: "block", body: parseBlock(), line: t.line };
    }
    const expr = parseExpr();
    return { kind: "expr", expr, line: expr.line };
  }

  function parseExpr(): Expr {
    return parseAssign();
  }

  function parseAssign(): Expr {
    const left = parseOr();
    if (peek().type === "OP" && ASSIGN_OPS.has(peek().value)) {
      const op = advance();
      const right = parseAssign();
      return { kind: "assign", target: left, op: op.value, value: right, line: op.line };
    }
    return left;
  }

  function parseOr(): Expr {
    let left = parseAnd();
    while ((peek().type === "OP" && peek().value === "||") || (peek().type === "KEYWORD" && peek().value === "or")) {
      const op = advance();
      left = { kind: "binary", op: "||", left, right: parseAnd(), line: op.line };
    }
    return left;
  }

  function parseAnd(): Expr {
    let left = parseEquality();
    while ((peek().type === "OP" && peek().value === "&&") || (peek().type === "KEYWORD" && peek().value === "and")) {
      const op = advance();
      left = { kind: "binary", op: "&&", left, right: parseEquality(), line: op.line };
    }
    return left;
  }

  function parseEquality(): Expr {
    let left = parseComparison();
    while (peek().type === "OP" && (peek().value === "==" || peek().value === "!=")) {
      const op = advance();
      left = { kind: "binary", op: op.value, left, right: parseComparison(), line: op.line };
    }
    return left;
  }

  function parseComparison(): Expr {
    let left = parseTerm();
    while (peek().type === "OP" && ["<", "<=", ">", ">="].includes(peek().value)) {
      const op = advance();
      left = { kind: "binary", op: op.value, left, right: parseTerm(), line: op.line };
    }
    return left;
  }

  function parseTerm(): Expr {
    let left = parseFactor();
    while (peek().type === "OP" && (peek().value === "+" || peek().value === "-")) {
      const op = advance();
      left = { kind: "binary", op: op.value, left, right: parseFactor(), line: op.line };
    }
    return left;
  }

  function parseFactor(): Expr {
    let left = parsePower();
    while (peek().type === "OP" && ["*", "/", "%"].includes(peek().value)) {
      const op = advance();
      left = { kind: "binary", op: op.value, left, right: parsePower(), line: op.line };
    }
    return left;
  }

  function parsePower(): Expr {
    const left = parseUnary();
    if (peek().type === "OP" && peek().value === "**") {
      const op = advance();
      return { kind: "binary", op: "**", left, right: parsePower(), line: op.line };
    }
    return left;
  }

  function parseUnary(): Expr {
    const t = peek();
    if (t.type === "OP" && (t.value === "-" || t.value === "!")) {
      advance();
      return { kind: "unary", op: t.value, expr: parseUnary(), line: t.line };
    }
    if (t.type === "KEYWORD" && t.value === "not") {
      advance();
      return { kind: "unary", op: "!", expr: parseUnary(), line: t.line };
    }
    if (t.type === "OP" && (t.value === "++" || t.value === "--")) {
      advance();
      return { kind: "update", target: parsePostfix(), op: t.value, prefix: true, line: t.line };
    }
    if (t.type === "KEYWORD" && t.value === "new") {
      advance();
      return parsePostfix();
    }
    return parsePostfix();
  }

  function parsePostfix(): Expr {
    let expr = parsePrimary();
    while (true) {
      if (match("LPAREN")) {
        const args: Expr[] = [];
        while (peek().type !== "RPAREN" && peek().type !== "EOF") {
          args.push(parseExpr());
          if (!match("COMMA")) break;
        }
        expect("RPAREN");
        expr = { kind: "call", callee: expr, args, line: expr.line };
      } else if (match("DOT") || match("DOUBLE_COLON")) {
        const prop = advance();
        if (prop.type !== "IDENT" && prop.type !== "KEYWORD") {
          throw new AltherSyntaxError(`Expected property name, got '${prop.value}'`, prop.line);
        }
        expr = { kind: "member", object: expr, property: prop.value, line: prop.line };
      } else if (match("LBRACKET")) {
        const idx = parseExpr();
        expect("RBRACKET");
        expr = { kind: "index", object: expr, index: idx, line: expr.line };
      } else if (peek().type === "OP" && (peek().value === "++" || peek().value === "--")) {
        const op = advance();
        expr = { kind: "update", target: expr, op: op.value as "++" | "--", prefix: false, line: op.line };
      } else {
        break;
      }
    }
    return expr;
  }

  function parsePrimary(): Expr {
    const t = peek();
    if (t.type === "NUMBER") { advance(); return { kind: "number", value: Number(t.value), line: t.line }; }
    if (t.type === "STRING") { advance(); return { kind: "string", value: t.value, line: t.line }; }
    if (t.type === "KEYWORD" && t.value === "true") { advance(); return { kind: "bool", value: true, line: t.line }; }
    if (t.type === "KEYWORD" && t.value === "false") { advance(); return { kind: "bool", value: false, line: t.line }; }
    if (t.type === "KEYWORD" && (t.value === "null" || t.value === "nil")) { advance(); return { kind: "null", line: t.line }; }
    if (t.type === "KEYWORD" && (t.value === "fn" || t.value === "func")) {
      advance();
      const params = parseParams();
      const body = parseBlock();
      return { kind: "fn", params, body, line: t.line };
    }
    if (t.type === "IDENT") { advance(); return { kind: "ident", name: t.value, line: t.line }; }
    if (match("LPAREN")) {
      const expr = parseExpr();
      expect("RPAREN");
      return expr;
    }
    if (match("LBRACKET")) {
      const items: Expr[] = [];
      while (peek().type !== "RBRACKET" && peek().type !== "EOF") {
        items.push(parseExpr());
        if (!match("COMMA")) break;
      }
      expect("RBRACKET");
      return { kind: "array", items, line: t.line };
    }
    if (match("LBRACE")) {
      const entries: { key: string; value: Expr }[] = [];
      while (peek().type !== "RBRACE" && peek().type !== "EOF") {
        const kTok = advance();
        if (kTok.type !== "IDENT" && kTok.type !== "STRING" && kTok.type !== "KEYWORD") {
          throw new AltherSyntaxError(`Expected object key, got '${kTok.value}'`, kTok.line);
        }
        expect("COLON");
        const value = parseExpr();
        entries.push({ key: kTok.value, value });
        if (!match("COMMA")) break;
      }
      expect("RBRACE");
      return { kind: "object", entries, line: t.line };
    }
    throw new AltherSyntaxError(`Unexpected token '${t.value || t.type}'`, t.line);
  }

  const program: Stmt[] = [];
  while (peek().type !== "EOF") {
    skipSemi();
    if (peek().type === "EOF") break;
    program.push(parseStmt());
    skipSemi();
  }
  return program;
}