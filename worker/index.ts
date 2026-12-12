// Worker entry: serves the JSON API. Every other path is answered by the static
// assets in dist/ (see wrangler.toml), with index.html as the SPA fallback.

import * as backfill from "@/app/api/backfill/route";
import * as categorize from "@/app/api/categorize/route";
import * as exportCsv from "@/app/api/export/route";
import * as history from "@/app/api/history/route";
import * as read from "@/app/api/read/route";
import * as readingHistory from "@/app/api/reading-history/route";
import * as settings from "@/app/api/settings/route";
import * as similar from "@/app/api/similar/route";
import * as translate from "@/app/api/translate/route";

type Handler = (
  request: Request,
  env: CloudflareEnv,
  ctx: ExecutionContext
) => Promise<Response>;

// Each route module exports one function per HTTP method it supports.
export const routes = new Map<string, Partial<Record<string, Handler>>>([
  ["/api/backfill", { POST: backfill.POST }],
  ["/api/categorize", { POST: categorize.POST }],
  ["/api/export", { GET: exportCsv.GET }],
  ["/api/history", { GET: history.GET, PATCH: history.PATCH, DELETE: history.DELETE }],
  ["/api/read", { POST: read.POST }],
  ["/api/reading-history", { GET: readingHistory.GET, DELETE: readingHistory.DELETE }],
  ["/api/settings", { GET: settings.GET, PUT: settings.PUT }],
  ["/api/similar", { POST: similar.POST }],
  ["/api/translate", { POST: translate.POST }],
]);

const worker = {
  async fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext): Promise<Response> {
    const methods = routes.get(new URL(request.url).pathname);
    if (!methods) {
      return Response.json({ error: "존재하지 않는 API입니다" }, { status: 404 });
    }
    const handler = Object.hasOwn(methods, request.method) ? methods[request.method] : undefined;
    if (!handler) {
      return Response.json(
        { error: "지원하지 않는 요청 방식입니다" },
        { status: 405, headers: { Allow: Object.keys(methods).join(", ") } }
      );
    }
    return handler(request, env, ctx);
  },
};

export default worker;
