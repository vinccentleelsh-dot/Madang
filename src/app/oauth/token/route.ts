import { exchangeCode, refreshTokens } from "@/lib/aiConnect";
import { resourceOk } from "@/lib/aiOauth";
import { siteBase } from "@/lib/util";

const NO_STORE = { "Cache-Control": "no-store", Pragma: "no-cache" };
const error = (e: string) => Response.json({ error: e }, { status: 400, headers: NO_STORE });

/** 교환 번호나 갱신용 출입증을 받아 새 출입증을 내줍니다. */
export async function POST(req: Request) {
  const f = new URLSearchParams((await req.text()).slice(0, 10_000));
  const get = (k: string) => f.get(k) ?? "";
  if (!resourceOk(siteBase() || new URL(req.url).origin, f.get("resource"))) return error("invalid_target");
  const clientId = get("client_id");
  if (!clientId) return error("invalid_request");

  if (get("grant_type") === "authorization_code") {
    const t = await exchangeCode({ code: get("code"), clientId, redirectUri: get("redirect_uri"), verifier: get("code_verifier") });
    return t ? Response.json(t, { headers: NO_STORE }) : error("invalid_grant");
  }
  if (get("grant_type") === "refresh_token") {
    const t = await refreshTokens({ token: get("refresh_token"), clientId });
    return t ? Response.json(t, { headers: NO_STORE }) : error("invalid_grant");
  }
  return error("unsupported_grant_type");
}
