import { describe, expect, it } from "vitest";
import { repairInputSchema } from "@/lib/repair";
import { createRepairPatch } from "@/lib/repair-patch";

const validInput = {
  filename: "main.al",
  language: "Alther" as const,
  code: 'print("hello")',
  error: "Expected a closing brace on line 4",
};

describe("AI repair submissions", () => {
  it("accepts a concrete Alther file and error report", () => {
    const result = repairInputSchema.parse(validInput);
    expect(result.filename).toBe("main.al");
    expect(result.language).toBe("Alther");
  });

  it("rejects an empty error description instead of sending an ambiguous AI request", () => {
    const result = repairInputSchema.safeParse({ ...validInput, error: "  " });
    expect(result.success).toBe(false);
  });

  it("rejects files above the 60,000 character submission limit", () => {
    const result = repairInputSchema.safeParse({ ...validInput, code: "x".repeat(60_001) });
    expect(result.success).toBe(false);
  });

  it("creates a GitHub-compatible patch containing the original and corrected code", () => {
    const patch = createRepairPatch("main.al", 'print("old")', 'print("fixed")');
    expect(patch).toContain("--- a/main.al");
    expect(patch).toContain("+++ b/main.al");
    expect(patch).toContain('-print("old")');
    expect(patch).toContain('+print("fixed")');
  });
});
