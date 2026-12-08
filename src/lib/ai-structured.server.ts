import { streamResponse } from "@lovable.dev/ai-gateway";

/** Streams a strict structured response and returns the parsed JSON (or a refusal). */
export async function runStructured(instructions: string, prompt: string, name: string, schema: Record<string, unknown>) {
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions,
    input: [{ role: "user", content: prompt }],
    reasoning: { effort: "medium" },
    text: { format: { type: "json_schema", name, schema, strict: true } },
  });
  let output = "";
  let refusal = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") output += event.delta;
    if (event.type === "response.output_text.done") output = event.text;
    if (event.type === "response.refusal.delta") refusal += event.delta;
    if (event.type === "response.refusal.done") refusal = event.refusal;
  }
  if (refusal) return { refusal } as const;
  return { json: JSON.parse(output) as unknown } as const;
}

export const FIX_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "diagnosis", "fixedCode", "changes", "verification", "confidence"],
  properties: {
    summary: { type: "string" },
    diagnosis: { type: "string" },
    fixedCode: { type: "string", description: "The complete updated file, no markdown fences." },
    changes: {
      type: "array",
      maxItems: 12,
      items: { type: "object", additionalProperties: false, required: ["title", "detail"], properties: { title: { type: "string" }, detail: { type: "string" } } },
    },
    verification: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
} as const;

export const REVIEW_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "summary", "risks"],
  properties: {
    verdict: { type: "string", enum: ["safe", "unsafe"] },
    summary: { type: "string" },
    risks: {
      type: "array",
      maxItems: 12,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["severity", "title", "detail"],
        properties: { severity: { type: "string", enum: ["low", "medium", "high", "critical"] }, title: { type: "string" }, detail: { type: "string" } },
      },
    },
  },
} as const;
