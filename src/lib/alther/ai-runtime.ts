import type { AltherCallable, AltherObject, AltherValue, RegisteredAgent } from "./types";

function isCallable(v: AltherValue | undefined): v is AltherCallable {
  return typeof v === "object" && v !== null && !Array.isArray(v) && "__callable" in v;
}

function isObj(v: AltherValue | undefined): v is AltherObject {
  return typeof v === "object" && v !== null && !Array.isArray(v) && !("__callable" in v);
}

function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

export function embedText(text: string, dims = 48): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = tokenizeText(text);
  const features: string[] = [...tokens];
  for (const t of tokens) {
    for (let i = 0; i <= t.length - 3; i++) {
      features.push(t.slice(i, i + 3));
    }
  }
  for (const f of features) {
    let h = 2166136261;
    for (let i = 0; i < f.length; i++) {
      h ^= f.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % dims;
    vec[idx] = (vec[idx] ?? 0) + 1;
  }
  const norm = Math.sqrt(vec.reduce((s, x) => s + x * x, 0)) || 1;
  return vec.map((x) => Number((x / norm).toFixed(4)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : Number((dot / denom).toFixed(4));
}

interface TrainedModel {
  labels: string[];
  labelCounts: Record<string, number>;
  wordCounts: Record<string, Record<string, number>>;
  totalWords: Record<string, number>;
  vocabSize: number;
  totalSamples: number;
}

function trainClassifier(samples: AltherValue[]): TrainedModel {
  const labelCounts: Record<string, number> = {};
  const wordCounts: Record<string, Record<string, number>> = {};
  const totalWords: Record<string, number> = {};
  const vocab = new Set<string>();
  let totalSamples = 0;

  for (const item of samples) {
    if (!isObj(item)) continue;
    const text = String(item["text"] ?? "");
    const label = String(item["label"] ?? "unknown");
    labelCounts[label] = (labelCounts[label] ?? 0) + 1;
    totalSamples++;
    const words = tokenizeText(text);
    const bucket = (wordCounts[label] ??= {});
    for (const w of words) {
      vocab.add(w);
      bucket[w] = (bucket[w] ?? 0) + 1;
      totalWords[label] = (totalWords[label] ?? 0) + 1;
    }
  }

  return {
    labels: Object.keys(labelCounts),
    labelCounts,
    wordCounts,
    totalWords,
    vocabSize: Math.max(vocab.size, 1),
    totalSamples: Math.max(totalSamples, 1),
  };
}

function predictClassifier(model: TrainedModel, text: string): { label: string; confidence: number } {
  const words = tokenizeText(text);
  if (model.labels.length === 0) return { label: "unknown", confidence: 0 };

  const scores: { label: string; logProb: number }[] = [];
  for (const label of model.labels) {
    let logProb = Math.log((model.labelCounts[label] ?? 1) / model.totalSamples);
    const bucket = model.wordCounts[label] ?? {};
    const denom = (model.totalWords[label] ?? 0) + model.vocabSize;
    for (const w of words) {
      logProb += Math.log(((bucket[w] ?? 0) + 1) / denom);
    }
    scores.push({ label, logProb });
  }

  scores.sort((a, b) => b.logProb - a.logProb);
  const maxLog = scores[0]?.logProb ?? 0;
  const expSum = scores.reduce((sum, s) => sum + Math.exp(s.logProb - maxLog), 0);
  const best = scores[0]!;
  const confidence = Number((Math.exp(best.logProb - maxLog) / (expSum || 1)).toFixed(3));
  return { label: best.label, confidence };
}

export function createAINamespace(
  onAiLog: (text: string) => void,
  registerAgent: (agent: RegisteredAgent) => void,
  formatVal: (v: AltherValue) => string,
): AltherObject {
  const modelStore = new Map<string, TrainedModel>();
  let modelSeq = 1;

  return {
    embed: {
      __callable: true,
      name: "ai::embed",
      call: (args) => embedText(String(args[0] ?? "")),
    },
    similarity: {
      __callable: true,
      name: "ai::similarity",
      call: (args) => {
        const a = Array.isArray(args[0]) ? args[0].map(Number) : embedText(String(args[0] ?? ""));
        const b = Array.isArray(args[1]) ? args[1].map(Number) : embedText(String(args[1] ?? ""));
        return cosineSimilarity(a, b);
      },
    },
    classify: {
      __callable: true,
      name: "ai::classify",
      call: (args) => {
        const text = String(args[0] ?? "");
        const labels = Array.isArray(args[1]) ? args[1].map(String) : [];
        if (labels.length === 0) return { label: "unknown", score: 0 };
        const tVec = embedText(text);
        let bestLabel = labels[0]!;
        let bestScore = -1;
        for (const lbl of labels) {
          const score = cosineSimilarity(tVec, embedText(lbl));
          if (score > bestScore) {
            bestScore = score;
            bestLabel = lbl;
          }
        }
        return { label: bestLabel, score: bestScore };
      },
    },
    train: {
      __callable: true,
      name: "ai::train",
      call: (args) => {
        const samples = Array.isArray(args[0]) ? args[0] : [];
        const id = `model_${modelSeq++}`;
        const trained = trainClassifier(samples);
        modelStore.set(id, trained);
        return {
          id,
          labels: trained.labels,
          samples: trained.totalSamples,
        };
      },
    },
    predict: {
      __callable: true,
      name: "ai::predict",
      call: (args) => {
        const modelObj = args[0];
        const text = String(args[1] ?? "");
        const id = isObj(modelObj) ? String(modelObj["id"] ?? "") : "";
        const model = modelStore.get(id);
        if (!model) return { label: "untrained", confidence: 0 };
        return predictClassifier(model, text);
      },
    },
    agent: {
      __callable: true,
      name: "ai::agent",
      call: (args) => {
        const cfg = isObj(args[0]) ? args[0] : {};
        const name = String(cfg["name"] ?? "AltherAgent");
        const role = String(cfg["role"] ?? "General Assistant");
        const system = String(cfg["system"] ?? "Be concise, structured, and helpful.");
        const tools = isObj(cfg["tools"]) ? cfg["tools"] : {};
        const rules = isObj(cfg["rules"]) ? cfg["rules"] : {};
        const memory: AltherValue[] = [];

        const askImpl = async (prompt: string, line = 0): Promise<string> => {
          memory.push({ role: "user", text: prompt });
          const lower = prompt.toLowerCase();
          const numbers = (prompt.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

          // 1. Check custom Alther tool functions
          for (const [toolName, toolFn] of Object.entries(tools)) {
            const normTool = toolName.toLowerCase().replace(/_/g, " ");
            const keywords = normTool.split(" ").filter((w) => w.length > 2);
            const matched =
              lower.includes(toolName.toLowerCase()) ||
              lower.includes(normTool) ||
              keywords.some((k) => lower.includes(k));
            if (matched && isCallable(toolFn)) {
              const toolArgs: AltherValue[] = numbers.length > 0 ? numbers : [prompt];
              const result = await toolFn.call(toolArgs, line);
              const reply = `[${name} -> tool ${toolName}()] ${formatVal(result)}`;
              memory.push({ role: "agent", text: reply });
              onAiLog(reply);
              return reply;
            }
          }

          // 2. Check custom rule triggers
          for (const [trigger, handler] of Object.entries(rules)) {
            if (lower.includes(trigger.toLowerCase())) {
              const reply = isCallable(handler)
                ? formatVal(await handler.call([prompt], line))
                : String(handler);
              const out = `[${name}] ${reply}`;
              memory.push({ role: "agent", text: out });
              onAiLog(out);
              return out;
            }
          }

          // 3. Contextual response using agent role, memory & available tools
          const toolList = Object.keys(tools);
          const hint =
            toolList.length > 0
              ? `Available tools: ${toolList.join(", ")}.`
              : `Memory entries: ${memory.length}.`;
          const reply = `[${name} | ${role}] Processed "${prompt}". (${system}) ${hint}`;
          memory.push({ role: "agent", text: reply });
          onAiLog(reply);
          return reply;
        };

        registerAgent({
          name,
          role,
          ask: (prompt) => askImpl(prompt, 0),
        });

        return {
          name,
          role,
          system,
          memory,
          ask: {
            __callable: true,
            name: `${name}.ask`,
            call: async (callArgs, line) => askImpl(String(callArgs[0] ?? ""), line),
          },
        };
      },
    },
  };
}