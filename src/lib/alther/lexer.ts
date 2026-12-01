import type { Token } from "./types";

const KEYWORDS = new Set([
  "let",
  "auto",
  "var",
  "const",
  "int",
  "float",
  "str",
  "bool",
  "fn",
  "func",
  "void",
  "if",
  "else",
  "elif",
  "while",
  "for",
  "in",
  "return",
  "break",
  "continue",
  "class",
  "struct",
  "new",
  "true",
  "false",
  "null",
  "nil",
  "and",
  "or",
  "not",
]);

const TWO_CHAR_OPS = new Set([
  "==",
  "!=",
  "<=",
  ">=",
  "&&",
  "||",
  "+=",
  "-=",
  "*=",
  "/=",
  "++",
  "--",
  "**",
  "->",
]);

const ONE_CHAR_OPS = new Set(["+", "-", "*", "/", "%", "=", "!", "<", ">"]);

export class AltherSyntaxError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(message);
    this.name = "AltherSyntaxError";
    this.line = line;
  }
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const peek = (offset = 0) => source[i + offset] ?? "";
  const advance = () => {
    const ch = source[i++] ?? "";
    if (ch === "\n") {
      line++;
      col = 1;
    } else {
      col++;
    }
    return ch;
  };

  while (i < source.length) {
    const ch = peek();

    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance();
      continue;
    }

    // Line comments: // or #
    if ((ch === "/" && peek(1) === "/") || ch === "#") {
      while (i < source.length && peek() !== "\n") advance();
      continue;
    }

    // Block comments: /* ... */
    if (ch === "/" && peek(1) === "*") {
      advance();
      advance();
      while (i < source.length && !(peek() === "*" && peek(1) === "/")) {
        advance();
      }
      if (i < source.length) {
        advance();
        advance();
      }
      continue;
    }

    const startLine = line;
    const startCol = col;

    // Numbers
    if (/[0-9]/.test(ch)) {
      let num = "";
      let hasDot = false;
      while (i < source.length && (/[0-9]/.test(peek()) || (peek() === "." && !hasDot && /[0-9]/.test(peek(1))))) {
        if (peek() === ".") hasDot = true;
        num += advance();
      }
      tokens.push({ type: "NUMBER", value: num, line: startLine, col: startCol });
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'") {
      const quote = advance();
      let str = "";
      while (i < source.length && peek() !== quote) {
        const c = advance();
        if (c === "\\") {
          const esc = advance();
          if (esc === "n") str += "\n";
          else if (esc === "t") str += "\t";
          else if (esc === "r") str += "\r";
          else str += esc;
        } else {
          str += c;
        }
      }
      if (peek() !== quote) {
        throw new AltherSyntaxError("Unterminated string literal", startLine);
      }
      advance();
      tokens.push({ type: "STRING", value: str, line: startLine, col: startCol });
      continue;
    }

    // Identifiers & keywords
    if (/[A-Za-z_]/.test(ch)) {
      let id = "";
      while (i < source.length && /[A-Za-z0-9_]/.test(peek())) {
        id += advance();
      }
      tokens.push({
        type: KEYWORDS.has(id) ? "KEYWORD" : "IDENT",
        value: id,
        line: startLine,
        col: startCol,
      });
      continue;
    }

    // :: namespace access
    if (ch === ":" && peek(1) === ":") {
      advance();
      advance();
      tokens.push({ type: "DOUBLE_COLON", value: "::", line: startLine, col: startCol });
      continue;
    }

    // Two-char operators
    const two = ch + peek(1);
    if (TWO_CHAR_OPS.has(two)) {
      advance();
      advance();
      tokens.push({ type: "OP", value: two, line: startLine, col: startCol });
      continue;
    }

    // Single-char punctuation & operators
    if (ch === "(") { advance(); tokens.push({ type: "LPAREN", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === ")") { advance(); tokens.push({ type: "RPAREN", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === "{") { advance(); tokens.push({ type: "LBRACE", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === "}") { advance(); tokens.push({ type: "RBRACE", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === "[") { advance(); tokens.push({ type: "LBRACKET", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === "]") { advance(); tokens.push({ type: "RBRACKET", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === ",") { advance(); tokens.push({ type: "COMMA", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === ":") { advance(); tokens.push({ type: "COLON", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === ".") { advance(); tokens.push({ type: "DOT", value: ch, line: startLine, col: startCol }); continue; }
    if (ch === ";") { advance(); tokens.push({ type: "SEMI", value: ch, line: startLine, col: startCol }); continue; }
    if (ONE_CHAR_OPS.has(ch)) {
      advance();
      tokens.push({ type: "OP", value: ch, line: startLine, col: startCol });
      continue;
    }

    throw new AltherSyntaxError(`Unexpected character '${ch}'`, startLine);
  }

  tokens.push({ type: "EOF", value: "", line, col });
  return tokens;
}