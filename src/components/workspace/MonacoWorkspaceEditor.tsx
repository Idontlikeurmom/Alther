import Editor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import { useEffect, useRef } from "react";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import CssWorker from "monaco-editor/language/css/css.worker.js?worker";
import HtmlWorker from "monaco-editor/language/html/html.worker.js?worker";
import JsonWorker from "monaco-editor/language/json/json.worker.js?worker";
import TsWorker from "monaco-editor/language/typescript/ts.worker.js?worker";

self.MonacoEnvironment = {
  getWorker(_workerId, label) {
    if (label === "json") return new JsonWorker();
    if (label === "css" || label === "scss" || label === "less") return new CssWorker();
    if (label === "html" || label === "handlebars" || label === "razor") return new HtmlWorker();
    if (label === "typescript" || label === "javascript") return new TsWorker();
    return new EditorWorker();
  },
};

loader.config({ monaco });

const MONACO_LANGUAGES: Record<string, string> = {
  Alther: "alther",
  JavaScript: "javascript",
  TypeScript: "typescript",
  Python: "python",
  "C++": "cpp",
  HTML: "html",
  CSS: "css",
  JSON: "json",
  Lua: "lua",
};

let altherRegistered = false;

function registerAlther(instance: typeof monaco) {
  if (altherRegistered) return;
  altherRegistered = true;
  instance.languages.register({ id: "alther", extensions: [".al"], aliases: ["Alther"] });
  instance.languages.setMonarchTokensProvider("alther", {
    keywords: ["fn", "struct", "class", "auto", "let", "int", "float", "string", "bool", "if", "else", "for", "in", "while", "return", "break", "continue", "true", "false", "null", "self"],
    tokenizer: {
      root: [
        [/\/\/.*$/, "comment"],
        [/\/\*/, "comment", "@comment"],
        [/[a-zA-Z_]\w*(?=\s*::)/, "type"],
        [/[a-zA-Z_]\w*/, { cases: { "@keywords": "keyword", "@default": "identifier" } }],
        [/\d+(\.\d+)?/, "number"],
        [/"/, { token: "string.quote", bracket: "@open", next: "@string" }],
        [/[{}()[\]]/, "@brackets"],
        [/[=+\-*/%!<>&|]+/, "operator"],
      ],
      comment: [
        [/[^/*]+/, "comment"],
        [/\*\//, "comment", "@pop"],
        [/[/*]/, "comment"],
      ],
      string: [
        [/[^\\"{]+/, "string"],
        [/\{[^}]*\}/, "variable"],
        [/\\./, "string.escape"],
        [/"/, { token: "string.quote", bracket: "@close", next: "@pop" }],
      ],
    },
  } as monaco.languages.IMonarchLanguage);
  instance.editor.defineTheme("alther-ocean", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "53748C", fontStyle: "italic" },
      { token: "keyword", foreground: "67B7FF" },
      { token: "type", foreground: "45D9E8" },
      { token: "number", foreground: "A8C7FA" },
      { token: "string", foreground: "7FDBCA" },
      { token: "variable", foreground: "E2C675" },
      { token: "operator", foreground: "9BB7D4" },
      { token: "identifier", foreground: "D6E6F5" },
    ],
    colors: {
      "editor.background": "#07111F",
      "editor.foreground": "#D6E6F5",
      "editor.lineHighlightBackground": "#0B1B2C",
      "editorLineNumber.foreground": "#36536D",
      "editorLineNumber.activeForeground": "#7FB9E8",
      "editorCursor.foreground": "#52C7F2",
      "editor.selectionBackground": "#164A70",
      "editor.inactiveSelectionBackground": "#10344F",
      "editorIndentGuide.background1": "#173149",
      "editorIndentGuide.activeBackground1": "#285573",
      "editorWidget.background": "#0A1828",
      "editorWidget.border": "#1C3A54",
      "input.background": "#07111F",
      "focusBorder": "#2D9CDB",
    },
  });
}

interface MonacoWorkspaceEditorProps {
  fileId: string;
  filename: string;
  language: string;
  value: string;
  onChange: (value: string) => void;
  onRun: () => void;
}

export default function MonacoWorkspaceEditor({ fileId, filename, language, value, onChange, onRun }: MonacoWorkspaceEditorProps) {
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && editor.getValue() !== value) {
      editor.pushUndoStop();
      editor.setValue(value);
      editor.setPosition({ lineNumber: 1, column: 1 });
    }
  }, [fileId, value]);

  const handleMount: OnMount = (editor, instance) => {
    editorRef.current = editor;
    if (editor.getValue() !== value) editor.setValue(value);
    editor.focus();
    editor.addCommand(instance.KeyMod.CtrlCmd | instance.KeyCode.Enter, () => onRunRef.current());
  };

  return (
    <Editor
      path={`${fileId}/${filename}`}
      language={MONACO_LANGUAGES[language] ?? "plaintext"}
      value={value}
      theme="alther-ocean"
      beforeMount={registerAlther}
      onMount={handleMount}
      onChange={(next) => onChange(next ?? "")}
      loading={<div className="grid h-full place-items-center bg-editor text-sm text-muted-foreground">Loading editor…</div>}
      options={{
        automaticLayout: true,
        fontFamily: "IBM Plex Mono, monospace",
        fontSize: 13,
        lineHeight: 22,
        minimap: { enabled: true, maxColumn: 80 },
        padding: { top: 16, bottom: 16 },
        smoothScrolling: true,
        cursorBlinking: "smooth",
        cursorSmoothCaretAnimation: "on",
        scrollBeyondLastLine: false,
        renderLineHighlight: "all",
        bracketPairColorization: { enabled: true },
        guides: { bracketPairs: true, indentation: true },
        tabSize: 2,
        insertSpaces: true,
        wordWrap: "off",
        fixedOverflowWidgets: true,
      }}
    />
  );
}
