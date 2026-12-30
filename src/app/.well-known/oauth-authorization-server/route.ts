import { serverMetadata } from "@/lib/aiOauth";
import { siteBase } from "@/lib/util";

/** 허락 화면과 출입증 주소를 알려 주는 공개 문서 (RFC 8414) */
export async function GET(req: Request) {
  return Response.json(serverMetadata(siteBase() || new URL(req.url).origin));
}
