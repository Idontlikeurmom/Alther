import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { REPAIR_LANGUAGES } from "@/lib/repair";

export interface WorkspaceFile {
  id: string;
  name: string;
  language: string;
  content: string;
}

interface RepairApplication {
  fileId?: string;
  filename: string;
  language: string;
  content: string;
}

interface WorkspaceContextValue {
  files: WorkspaceFile[];
  activeFile: WorkspaceFile;
  activeFileId: string;
  setActiveFileId: (id: string) => void;
  updateFile: (id: string, content: string) => void;
  createFile: (name: string, language?: string, content?: string, id?: string) => string;
  deleteFile: (id: string) => void;
  applyRepair: (repair: RepairApplication) => string;
}

const STORAGE_KEY = "alther:ocean-workspace:v1";
const DEFAULT_FILE: WorkspaceFile = {
  id: "main-al",
  name: "main.al",
  language: "Alther",
    content: `// Welcome to Alther\n// C++ structure with Python and Lua simplicity.\n\nfn greet(name) {\n  return "Hello, {name}!";\n}\n\nauto message = greet("developer");\nprint(message);\n\nfor (int i = 1; i <= 3; i++) {\n  print("Orbit {i} complete");\n}`, 
};

export function languageForFilename(filename: string): string {
  const extension = filename.split(".").pop()?.toLowerCase();
  const languages: Record<string, string> = {
    al: "Alther",
    js: "JavaScript",
    mjs: "JavaScript",
    ts: "TypeScript",
    py: "Python",
    cpp: "C++",
    cc: "C++",
    html: "HTML",
    css: "CSS",
    json: "JSON",
    lua: "Lua",
  };
  return languages[extension ?? ""] ?? "Alther";
}

function isWorkspaceFile(value: unknown): value is WorkspaceFile {
  if (!value || typeof value !== "object") return false;
  const file = value as Record<string, unknown>;
  return (
    typeof file["id"] === "string" &&
    typeof file["name"] === "string" &&
    typeof file["language"] === "string" &&
    typeof file["content"] === "string" &&
    REPAIR_LANGUAGES.includes(file["language"] as (typeof REPAIR_LANGUAGES)[number])
  );
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [files, setFiles] = useState<WorkspaceFile[]>([DEFAULT_FILE]);
  const [activeFileId, setActiveFileId] = useState(DEFAULT_FILE.id);
  const hydratedRef = useRef(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as { files?: unknown; activeFileId?: unknown };
        const restored = Array.isArray(parsed.files) ? parsed.files.filter(isWorkspaceFile).slice(0, 30) : [];
        if (restored.length > 0) {
          setFiles(restored);
          const active = restored.find((file) => file.id === parsed.activeFileId);
          setActiveFileId(active?.id ?? restored[0]!.id);
        }
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ files, activeFileId }));
  }, [files, activeFileId]);

  const updateFile = useCallback((id: string, content: string) => {
    setFiles((current) => current.map((file) => (file.id === id ? { ...file, content } : file)));
  }, []);

  const createFile = useCallback((name: string, language?: string, content = "", id?: string) => {
    const fileId = id ?? `file-${crypto.randomUUID()}`;
    const file: WorkspaceFile = {
      id: fileId,
      name,
      language: language ?? languageForFilename(name),
      content,
    };
    setFiles((current) => {
      const existing = current.find((item) => item.id === fileId);
      if (existing) return current.map((item) => (item.id === fileId ? file : item));
      return [...current, file].slice(-30);
    });
    setActiveFileId(fileId);
    return fileId;
  }, []);

  const deleteFile = useCallback((id: string) => {
    setFiles((current) => {
      if (current.length === 1) return current;
      const next = current.filter((file) => file.id !== id);
      setActiveFileId((active) => (active === id ? next[0]!.id : active));
      return next;
    });
  }, []);

  const applyRepair = useCallback((repair: RepairApplication) => {
    const existing = files.find((file) => file.name === repair.filename) ?? files.find((file) => file.id === repair.fileId);
    const repairedId = existing?.id ?? repair.fileId ?? `file-${crypto.randomUUID()}`;
    setFiles((current) => {
      const currentExisting = current.find((file) => file.id === repairedId);
      if (currentExisting) {
        return current.map((file) =>
          file.id === repairedId ? { ...file, name: repair.filename, language: repair.language, content: repair.content } : file,
        );
      }
      const nextFile = { id: repairedId, name: repair.filename, language: repair.language, content: repair.content };
      return [...current, nextFile].slice(-30);
    });
    setActiveFileId(repairedId);
    return repairedId;
  }, [files]);

  const activeFile = files.find((file) => file.id === activeFileId) ?? files[0] ?? DEFAULT_FILE;
  const value = useMemo(
    () => ({ files, activeFile, activeFileId: activeFile.id, setActiveFileId, updateFile, createFile, deleteFile, applyRepair }),
    [files, activeFile, setActiveFileId, updateFile, createFile, deleteFile, applyRepair],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return context;
}
