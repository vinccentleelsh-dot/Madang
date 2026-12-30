import { resourceMetadata } from "@/lib/aiOauth";
import { siteBase } from "@/lib/util";

/** 연결 주소가 어디서 허락을 받는지 알려 주는 공개 문서 (RFC 9728) */
export async function GET(req: Request, ctx: { params: Promise<{ path?: string[] }> }) {
  const path = (await ctx.params).path?.join("/") ?? "mcp";
  if (path !== "mcp") return new Response(null, { status: 404 });
  return Response.json(resourceMetadata(siteBase() || new URL(req.url).origin));
}
