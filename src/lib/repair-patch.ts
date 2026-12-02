import { createTwoFilesPatch } from "diff";

export function createRepairPatch(filename: string, originalCode: string, fixedCode: string): string {
  return createTwoFilesPatch(`a/${filename}`, `b/${filename}`, originalCode, fixedCode, "Before AI repair", "After AI repair");
}
