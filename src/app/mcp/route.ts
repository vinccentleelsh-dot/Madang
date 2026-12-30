import { createMcpHandler } from "@modelcontextprotocol/server";
import { callerOf, type AiCaller } from "@/lib/aiConnect";
import { SCOPE, resourceMetadataUrl } from "@/lib/aiOauth";
import { buildServer } from "@/lib/aiTools";
import { siteBase } from "@/lib/util";

export const maxDuration = 30;

/** 개인 AI가 마당에 말을 거는 주소. 출입증이 있어야 하고, 요청마다 연결이 살아 있는지 다시 확인합니다. */
const handler = createMcpHandler((ctx) => buildServer(ctx.authInfo?.extra?.caller as AiCaller), {
  maxRequestBodySize: 256 * 1024,
  onerror: (e) => console.error("[mcp]", e.message),
});

async function serve(req: Request) {
  const token = /^Bearer ([\w.~+/-]+=*)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  const caller = token ? await callerOf(token) : null;
  if (!token || !caller) {
    const base = siteBase() || new URL(req.url).origin;
    const why = token ? `error="invalid_token", error_description="Expired or revoked", ` : "";
    return Response.json(
      { error: token ? "invalid_token" : "unauthorized" },
      { status: 401, headers: { "WWW-Authenticate": `Bearer ${why}scope="${SCOPE}", resource_metadata="${resourceMetadataUrl(base)}"`, "Cache-Control": "no-store" } },
    );
  }
  const res = await handler.fetch(req, { authInfo: { token, clientId: caller.clientId, scopes: [SCOPE], extra: { caller } } });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export { serve as GET, serve as POST, serve as DELETE };
