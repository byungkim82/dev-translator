import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EDGE_EMBEDDING_VERSION } from "@/lib/ai/embedding-edge";
import worker, { routes } from "./index";
import { createTestDB } from "./test/d1";

let sqlite: ReturnType<typeof createTestDB>["sqlite"];
let env: CloudflareEnv;
let background: Promise<unknown>[];
const ctx = {
  waitUntil: (p: Promise<unknown>) => void background.push(p),
} as unknown as ExecutionContext;

function call(method: string, path: string, body?: unknown) {
  const request = new Request(`https://app.test${path}`, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return worker.fetch(request, env, ctx);
}

const json = async (response: Response) => (await response.json()) as Record<string, unknown>;

const events = async (response: Response) =>
  (await response.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Record<string, unknown>);

function addTranslation(id: string, korean: string, extra: { style?: string; favorite?: number; createdAt?: string } = {}) {
  sqlite
    .prepare(
      `INSERT INTO translations (id, korean_text, english_text, model, style, is_favorite, created_at, updated_at)
       VALUES (?, ?, ?, 'gemini-flash-lite', ?, ?, ?, 'old')`
    )
    .run(id, korean, `${id} "quoted"`, extra.style ?? "casual-work", extra.favorite ?? 0, extra.createdAt ?? `2026-01-0${id}`);
}

// Stands in for Gemini's SSE endpoint.
function stubGemini(finishReason = "STOP") {
  const chunk = (text: string, finish?: string) =>
    `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: finish }] })}\r\n\r\n`;
  const fetchMock = vi.fn(async () => new Response(chunk("Hello ") + chunk("team", finishReason)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  const db = createTestDB();
  sqlite = db.sqlite;
  background = [];
  env = {
    DB: db.DB,
    AI: { run: async () => ({ data: [[0.1, 0.2]] }) },
    GEMINI_API_KEY: "test-key",
  } as unknown as CloudflareEnv;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("routing", () => {
  it("exposes exactly the API the frontend relies on", () => {
    const table = Object.fromEntries([...routes].map(([path, methods]) => [path, Object.keys(methods)]));
    expect(table).toEqual({
      "/api/backfill": ["POST"],
      "/api/categorize": ["POST"],
      "/api/export": ["GET"],
      "/api/history": ["GET", "PATCH", "DELETE"],
      "/api/read": ["POST"],
      "/api/reading-history": ["GET", "DELETE"],
      "/api/settings": ["GET", "PUT"],
      "/api/similar": ["POST"],
      "/api/translate": ["POST"],
    });
  });

  it("answers unknown API paths with a JSON 404", async () => {
    const response = await call("GET", "/api/nope");
    expect(response.status).toBe(404);
    expect(await json(response)).toHaveProperty("error");
  });

  it("answers unsupported methods with 405 and the allowed ones", async () => {
    const response = await call("POST", "/api/settings");
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, PUT");
  });
});

describe("/api/history", () => {
  beforeEach(() => {
    addTranslation("1", "배포 완료", { favorite: 1 });
    addTranslation("2", "배포 실패", { style: "formal-work" });
    addTranslation("3", "회의 일정");
  });

  const ids = (body: Record<string, unknown>) => (body.translations as { id: string }[]).map((t) => t.id);

  it("applies query-string search, filters, sort and paging", async () => {
    const search = encodeURIComponent("배포");
    expect(ids(await json(await call("GET", `/api/history?search=${search}`)))).toEqual(["2", "1"]);
    expect(ids(await json(await call("GET", `/api/history?search=${search}&favorite=true`)))).toEqual(["1"]);
    expect(ids(await json(await call("GET", "/api/history?style=formal-work")))).toEqual(["2"]);

    const page = await json(await call("GET", "/api/history?sort=oldest&limit=2&page=1"));
    expect(ids(page)).toEqual(["1", "2"]);
    expect(page).toMatchObject({ total: 3, hasMore: true });
  });

  it("updates and deletes only the requested row", async () => {
    await call("PATCH", "/api/history", { id: "3", is_favorite: true });
    await call("DELETE", "/api/history", { id: "1" });
    expect(sqlite.prepare("SELECT id, is_favorite FROM translations ORDER BY id").all()).toEqual([
      { id: "2", is_favorite: 0 },
      { id: "3", is_favorite: 1 },
    ]);
  });
});

describe("other data routes", () => {
  it("saves settings and reads them back", async () => {
    await call("PUT", "/api/settings", { default_style: "formal-work", auto_copy: true, glossary: "PR은 그대로" });
    const { settings } = await json(await call("GET", "/api/settings"));
    expect(settings).toMatchObject({ default_style: "formal-work", auto_copy: 1, glossary: "PR은 그대로" });
  });

  it("exports CSV as a download with the Excel BOM and escaped quotes", async () => {
    addTranslation("1", "안녕");
    const response = await call("GET", "/api/export");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment; filename="translations_.*\.csv"$/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes)).toContain('"안녕","1 ""quoted"""');
  });
});

describe("/api/translate", () => {
  it("streams meta, deltas and done, then stores the embedding in the background", async () => {
    stubGemini();
    const response = await call("POST", "/api/translate", { koreanText: " 안녕 " });
    expect(response.headers.get("Content-Type")).toContain("application/x-ndjson");

    const received = await events(response);
    expect(received.map((e) => e.type)).toEqual(["meta", "delta", "delta", "done"]);
    expect(received[3]).toMatchObject({ english_text: "Hello team", truncated: false });

    expect(background).toHaveLength(1);
    await Promise.all(background);
    expect(
      sqlite.prepare("SELECT korean_text, english_text, embedding_v2, embedding_version FROM translations").all()
    ).toEqual([
      {
        korean_text: "안녕",
        english_text: "Hello team",
        embedding_v2: "[0.1,0.2]",
        embedding_version: EDGE_EMBEDDING_VERSION,
      },
    ]);
  });

  it("finishes the response without waiting for the embedding", async () => {
    stubGemini();
    env.AI = { run: () => new Promise(() => {}) } as unknown as Ai;
    const received = await events(await call("POST", "/api/translate", { koreanText: "안녕" }));
    expect(received.at(-1)).toMatchObject({ type: "done" });
  });

  it("returns the stored row for a repeated request without calling Gemini again", async () => {
    const gemini = stubGemini();
    await events(await call("POST", "/api/translate", { koreanText: "안녕" }));
    const second = await json(await call("POST", "/api/translate", { koreanText: "안녕" }));
    expect(second).toMatchObject({ cached: true, english_text: "Hello team" });
    expect(gemini).toHaveBeenCalledTimes(1);
  });
});

describe("/api/read", () => {
  const rows = () => sqlite.prepare("SELECT source_text, target_text FROM reading_history").all();

  it("logs the finished reading in the background, apart from translations", async () => {
    stubGemini();
    const received = await events(await call("POST", "/api/read", { englishText: "ship it" }));
    expect(received.at(-1)).toMatchObject({ type: "done", id: "" });
    expect(background).toHaveLength(1);
    await Promise.all(background);
    expect(rows()).toEqual([{ source_text: "ship it", target_text: "Hello team" }]);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM translations").get()).toEqual({ n: 0 });
  });

  it("does not log a truncated reading", async () => {
    stubGemini("MAX_TOKENS");
    const received = await events(await call("POST", "/api/read", { englishText: "ship it" }));
    expect(received.at(-1)).toMatchObject({ truncated: true });
    await Promise.all(background);
    expect(rows()).toEqual([]);
  });

  it("lists and deletes logged readings", async () => {
    stubGemini();
    await events(await call("POST", "/api/read", { englishText: "ship it" }));
    await Promise.all(background);
    const { entries } = await json(await call("GET", "/api/reading-history"));
    const [entry] = entries as { id: string; source_text: string }[];
    expect(entry.source_text).toBe("ship it");
    await call("DELETE", "/api/reading-history", { id: entry.id });
    expect(rows()).toEqual([]);
  });
});
