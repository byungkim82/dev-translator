// One-off, local-only model comparison (docs/Q7-translation-model-review.md).
// Translates sentences.json with every model using the app's real prompt and
// output cleanup, times each request, and writes a self-contained blind page.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cleanGeminiOutput } from "../../lib/ai/gemini";
import { createSseParser, extractDelta } from "../../lib/ai/sse";
import { buildTranslationPrompt } from "../../lib/prompts";

const DIR = "scripts/model-eval";
const OUT = `${DIR}/results`;
const GEMINI_URL = process.env.EVAL_GEMINI_URL ?? "https://generativelanguage.googleapis.com";
const OPENAI_URL = process.env.EVAL_OPENAI_URL ?? "https://api.openai.com";

interface Model {
  id: string;
  label: string;
  provider: "gemini" | "openai";
  thinkingLevel?: string;
  // USD per 1M tokens, checked 2026-12-11.
  price: { input: number; output: number };
}

// The first model is the baseline (today's default, with today's settings).
const MODELS: Model[] = [
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite (현재)", provider: "gemini", price: { input: 0.25, output: 1.5 } },
  { id: "gpt-6-luna", label: "GPT-6 Luna (추론 끔)", provider: "openai", price: { input: 0.1, output: 0.5 } },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", provider: "gemini", price: { input: 0.3, output: 2.5 } },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash (minimal)", provider: "gemini", thinkingLevel: "minimal", price: { input: 0.75, output: 3.75 } },
];

// Same values as STYLE_TEMPERATURES in lib/ai/gemini.ts.
const TEMPERATURE: Record<string, number> = { "casual-work": 0.3, "very-casual": 0.4 };

interface Output {
  text: string;
  firstMs: number;
  totalMs: number;
  usd: number;
}

function readKeys(): Record<string, string> {
  const keys: Record<string, string> = {};
  if (!existsSync(".dev.vars")) return keys;
  for (const line of readFileSync(".dev.vars", "utf8").split("\n")) {
    const match = line.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/);
    if (match) keys[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return keys;
}

function buildRequest(model: Model, prompt: string, style: string, keys: Record<string, string>): [string, RequestInit] {
  if (model.provider === "openai") {
    return [
      `${OPENAI_URL}/v1/responses`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${keys.OPENAI_API_KEY}` },
        body: JSON.stringify({
          model: model.id,
          input: prompt,
          stream: true,
          store: false,
          reasoning: { effort: "none" },
          max_output_tokens: 8192,
        }),
      },
    ];
  }
  return [
    `${GEMINI_URL}/v1beta/models/${model.id}:streamGenerateContent?alt=sse`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": keys.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: TEMPERATURE[style],
          maxOutputTokens: 8192,
          ...(model.thinkingLevel && { thinkingConfig: { thinkingLevel: model.thinkingLevel } }),
        },
      }),
    },
  ];
}

interface Usage {
  input: number;
  output: number;
}

// Normalizes one parsed SSE event from either provider.
function readEvent(provider: Model["provider"], event: unknown): { text?: string; usage?: Usage } {
  if (provider === "gemini") {
    const meta = (event as { usageMetadata?: Record<string, number> }).usageMetadata;
    return {
      text: extractDelta(event).text,
      usage: meta && {
        input: meta.promptTokenCount ?? 0,
        output: (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0),
      },
    };
  }
  const e = event as {
    type?: string;
    delta?: string;
    message?: string;
    response?: { usage?: { input_tokens: number; output_tokens: number } };
  };
  if (e.type === "error" || e.type === "response.failed" || e.type === "response.incomplete") {
    throw new Error(`OpenAI ${e.type}: ${e.message ?? JSON.stringify(e.response ?? {}).slice(0, 300)}`);
  }
  const usage = e.response?.usage;
  return {
    text: e.type === "response.output_text.delta" ? e.delta : undefined,
    usage: usage && { input: usage.input_tokens, output: usage.output_tokens },
  };
}

async function translate(model: Model, korean: string, style: string, keys: Record<string, string>): Promise<Output> {
  const [url, init] = buildRequest(model, buildTranslationPrompt(korean, style), style, keys);
  const start = performance.now();
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }

  const parser = createSseParser();
  const decoder = new TextDecoder();
  let text = "";
  let firstMs = 0;
  let usage: Usage = { input: 0, output: 0 };
  for await (const bytes of response.body as unknown as AsyncIterable<Uint8Array>) {
    for (const event of parser.push(decoder.decode(bytes, { stream: true }))) {
      const part = readEvent(model.provider, event);
      if (part.text && !text) firstMs = performance.now() - start;
      text += part.text ?? "";
      usage = part.usage ?? usage;
    }
  }
  if (!text.trim()) throw new Error("empty output");
  return {
    text: cleanGeminiOutput(text),
    firstMs: Math.round(firstMs),
    totalMs: Math.round(performance.now() - start),
    usd: (usage.input * model.price.input + usage.output * model.price.output) / 1e6,
  };
}

async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    return run();
  }
}

export async function main() {
  const keys = readKeys();
  const missing = ["GEMINI_API_KEY", "OPENAI_API_KEY"].filter((name) => !keys[name]);
  if (missing.length > 0) {
    console.error(`.dev.vars에 ${missing.join(", ")} 값이 없습니다. 키를 넣고 다시 실행하세요.`);
    process.exitCode = 1;
    return;
  }

  // Warm up each connection and surface a bad key or model name before the full run.
  for (const model of MODELS) {
    try {
      await withRetry(() => translate(model, "안녕하세요", "casual-work", keys));
      console.log(`✓ ${model.label}`);
    } catch (error) {
      console.error(`✗ ${model.label}: ${(error as Error).message}`);
      process.exitCode = 1;
      return;
    }
  }

  const sentences = JSON.parse(readFileSync(`${DIR}/sentences.json`, "utf8")) as [string, string][];
  const items = [];
  for (const [index, [style, korean]] of sentences.entries()) {
    const outputs: Record<string, Output> = {};
    // One request at a time, rotating who goes first, so timings stay comparable.
    for (let turn = 0; turn < MODELS.length; turn++) {
      const model = MODELS[(index + turn) % MODELS.length];
      outputs[model.id] = await withRetry(() => translate(model, korean, style, keys));
    }
    items.push({ style, korean, outputs });
    console.log(`${index + 1}/${sentences.length}`);
  }

  const data = {
    createdAt: new Date().toISOString(),
    models: MODELS.map(({ id, label }) => ({ id, label })),
    items,
  };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/data.json`, JSON.stringify(data, null, 2));
  // "<" is escaped so no translation can close the script tag.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  writeFileSync(`${OUT}/blind.html`, readFileSync(`${DIR}/blind.html`, "utf8").replace('"__DATA__"', () => json));
  console.log(`\n완료. 채점 화면: ${OUT}/blind.html`);
}
