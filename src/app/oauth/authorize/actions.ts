"use server";

import { redirect } from "next/navigation";
import { findClient, issueCode } from "@/lib/aiConnect";
import { pickGrants, grantError, type Grant } from "@/lib/aiGrants";
import { backTo, connectOpenFor, redirectAllowed, requestError } from "@/lib/aiOauth";
import { requireHome } from "@/lib/auth";
import { siteBase, str } from "@/lib/util";

/** 허락 화면의 버튼. 화면에서 온 값은 바뀌었을 수 있어 처음부터 다시 확인합니다. */
export async function decide(_: unknown, fd: FormData): Promise<{ error: string; grants: Grant[] } | undefined> {
  const { user } = await requireHome();
  const p = Object.fromEntries([...fd].filter((e): e is [string, string] => typeof e[1] === "string"));
  const grants = pickGrants(fd.getAll("grant").map(String));
  const base = siteBase();
  const client = await findClient(p.client_id);
  if (!client || !redirectAllowed(client, p.redirect_uri ?? "") || requestError(base, p) || !connectOpenFor(user.id)) {
    return { error: "연결 요청이 올바르지 않아요. AI 앱에서 연결을 다시 눌러 주세요.", grants };
  }
  if (str(fd, "answer") !== "yes") redirect(backTo(base, p.redirect_uri, p.state, { error: "access_denied" }));
  const error = grantError(grants);
  if (error) return { error, grants };
  const code = await issueCode({ userId: user.id, client, redirectUri: p.redirect_uri, challenge: p.code_challenge, grants });
  redirect(backTo(base, p.redirect_uri, p.state, { code }));
}
