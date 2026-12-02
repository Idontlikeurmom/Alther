import { z } from "zod";

export const REPAIR_LANGUAGES = [
  "Alther",
  "JavaScript",
  "TypeScript",
  "Python",
  "C++",
  "HTML",
  "CSS",
  "JSON",
  "Lua",
] as const;

export const repairInputSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1, "Add a filename.")
    .max(120, "Keep the filename under 120 characters.")
    .regex(/^[a-zA-Z0-9_./-]+$/, "Use letters, numbers, dots, slashes, underscores, or hyphens."),
  language: z.enum(REPAIR_LANGUAGES),
  code: z.string().min(1, "Add the code to inspect.").max(60_000, "Submit one file under 60,000 characters."),
  error: z
    .string()
    .trim()
    .min(3, "Describe the error or unexpected behavior.")
    .max(8_000, "Keep the error description under 8,000 characters."),
  fileId: z.string().max(100).optional(),
});

export const repairResultSchema = z.object({
  summary: z.string().min(1).max(500),
  diagnosis: z.string().min(1).max(4_000),
  fixedCode: z.string().min(1).max(80_000),
  changes: z
    .array(
      z.object({
        title: z.string().min(1).max(160),
        detail: z.string().min(1).max(800),
      }),
    )
    .max(12),
  verification: z.string().min(1).max(1_000),
  confidence: z.enum(["high", "medium", "low"]),
});

export type RepairInput = z.infer<typeof repairInputSchema>;
export type RepairResult = z.infer<typeof repairResultSchema>;

export interface RepairReport {
  id: string;
  createdAt: string;
  input: RepairInput;
  result: RepairResult;
  appliedFileId: string;
}

export type RepairResponse =
  | { ok: true; result: RepairResult }
  | { ok: false; error: string };
