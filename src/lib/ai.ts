import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { and, count, eq, gt, ne, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/db";
import { DEFAULT_DAILY_CAP, overLimit, type AiKind } from "@/lib/aiLimits";

const MODEL = "claude-opus-5-6";
const MAX_TOKENS = 32_000;
const TIMEOUT_MS = 120_000; // 한 번 더 시도해도 Vercel 함수 제한(300초) 안에 끝나도록

/** 키가 없으면 화면에서 AI 기능을 숨깁니다. */
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);

export type AiFailure = "off" | "limit" | "busy" | "too_long" | "refused" | "unreadable" | "error";
export type AiResult<T> = { ok: true; data: T } | { ok: false; reason: AiFailure; message: string };

const MESSAGES: Record<AiFailure, string> = {
  off: "지금은 AI 읽기를 쓸 수 없어요.",
  limit: "오늘 쓸 수 있는 AI 읽기 횟수를 다 썼어요. 내일 다시 해 주세요.",
  busy: "지금 AI를 쓰는 사람이 많아요. 잠시 뒤 다시 해 주세요.",
  too_long: "내용이 너무 길어서 다 읽지 못했어요. 나눠서 올려 주세요.",
  refused: "AI가 읽지 못하는 내용이에요.",
  unreadable: "내용을 알아보지 못했어요. 다시 해 보거나 다른 파일로 올려 주세요.",
  error: "AI로 읽지 못했어요. 잠시 뒤 다시 해 주세요.",
};
const fail = (reason: AiFailure): { ok: false; reason: AiFailure; message: string } => ({ ok: false, reason, message: MESSAGES[reason] });

/**
 * 글·사진·PDF를 Claude에게 보내 schema 모양의 결과로 받습니다.
 * - AI 쪽에서 실패하면 예외 대신 ok: false와 화면에 그대로 보일 문구를 돌려줘요.
 * - 집 내역이나 이름이 들어 있을 수 있으니, 보낸 내용과 답은 로그에 남기지 않습니다.
 * - 부르는 화면이나 라우트에 `export const maxDuration = 300`을 적어 주세요.
 */
export async function readWithAi<S extends z.ZodType>({
  userId,
  kind,
  system,
  content,
  schema: shape,
  effort = "medium",
}: {
  userId: string;
  kind: AiKind;
  system: string;
  content: Anthropic.Beta.BetaContentBlockParam[];
  schema: S;
  effort?: "low" | "medium" | "high";
}): Promise<AiResult<z.infer<S>>> {
  if (!aiEnabled()) return fail("off");
  const useId = await reserve(userId, kind);
  if (!useId) return fail("limit");

  let reason: AiFailure = "error";
  let usage: { input_tokens: number; output_tokens: number } | null = null;
  try {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 1 });
    const res = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        // 안전 분류기가 잘못 막으면 다른 모델이 이어서 답하게 합니다.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system,
        messages: [{ role: "user", content }],
        // 도우미가 바로 해석하게 두면 답이 끊겼을 때 예외가 나서, 스키마만 쓰고 해석은 멈춘 이유를 본 뒤에 합니다.
        output_config: { effort, format: { type: "json_schema", schema: betaZodOutputFormat(shape).schema } },
      })
      .finalMessage();
    usage = res.usage;
    if (res.stop_reason === "end_turn") {
      const text = res.content.findLast((b) => b.type === "text")?.text ?? "";
      const parsed = shape.safeParse(parseJson(text));
      if (parsed.success) {
        await settle(useId, true, usage);
        return { ok: true, data: parsed.data };
      }
      reason = "unreadable";
    } else if (res.stop_reason === "max_tokens" || res.stop_reason === "model_context_window_exceeded") reason = "too_long";
    else if (res.stop_reason === "refusal") reason = "refused";
    else reason = "unreadable"; // schema_enforcement_failed 등
    console.error("ai", kind, res.stop_reason);
  } catch (e) {
    // 오류 문구에는 보낸 내용이 섞일 수 있어 종류만 남깁니다.
    if (e instanceof Anthropic.RateLimitError || (e instanceof Anthropic.APIError && e.status === 529)) reason = "busy";
    else if (e instanceof Anthropic.APIError) reason = e.status === 413 ? "too_long" : "error";
    console.error("ai", kind, e instanceof Error ? e.name : "unknown", e instanceof Anthropic.APIError ? e.status : "");
  }
  await settle(useId, false, usage);
  return fail(reason);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** 횟수를 먼저 잡아 둡니다. 한도를 넘으면 null */
async function reserve(userId: string, kind: AiKind): Promise<string | null> {
  const db = await getDb();
  const t = schema.aiUses;
  const [row] = await db.insert(t).values({ userId, kind }).returning({ id: t.id });
  // 동시에 여러 번 불러도 넘지 않도록 먼저 넣고, 나보다 앞선 것만 셉니다.
  const today = and(
    gt(t.createdAt, sql`now() - interval '1 day'`),
    ne(t.id, row.id),
    sql`${t.createdAt} <= (select mine.created_at from ai_uses mine where mine.id = ${row.id})`,
  );
  const [[mine], [all]] = await Promise.all([
    db
      .select({ ok: sql<number>`count(*) filter (where ${t.ok})::int`, tries: count() })
      .from(t)
      .where(and(today, eq(t.userId, userId), eq(t.kind, kind))),
    db.select({ n: count() }).from(t).where(today),
  ]);
  const over = overLimit(kind, { ...mine, everyone: all.n }, Number(process.env.AI_DAILY_CAP) || DEFAULT_DAILY_CAP);
  if (!over) return row.id;
  if (over === "service") console.error("ai", kind, "daily cap reached");
  await db.delete(t).where(eq(t.id, row.id));
  return null;
}

async function settle(id: string, ok: boolean, usage: { input_tokens: number; output_tokens: number } | null) {
  const db = await getDb();
  await db.update(schema.aiUses).set({ ok, inputTokens: usage?.input_tokens, outputTokens: usage?.output_tokens }).where(eq(schema.aiUses.id, id));
}
