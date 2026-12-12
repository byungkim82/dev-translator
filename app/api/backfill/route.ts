import { backfillEmbeddingBatch } from "@/lib/backfill";

// P16 Phase 1: one-time backfill of bge-m3 edge embeddings for existing rows.
// Behind Cloudflare Access like the rest of the app. Processes one page per call
// and reports how many rows still lack a vector, so it can be invoked repeatedly
// until `remaining` is 0. Idempotent — only touches rows missing embedding_v2.
export async function POST(_request: Request, env: CloudflareEnv) {
  try {
    if (!env.AI) {
      return Response.json(
        { error: "AI 바인딩이 설정되지 않았습니다" },
        { status: 500 }
      );
    }

    const { processed } = await backfillEmbeddingBatch(env.DB, env.AI);

    const remainingRow = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM translations WHERE embedding_v2 IS NULL"
    ).first<{ n: number }>();

    return Response.json({
      processed,
      remaining: remainingRow?.n ?? 0,
    });
  } catch (error) {
    console.error("Backfill error:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "백필 중 오류가 발생했습니다" },
      { status: 500 }
    );
  }
}
