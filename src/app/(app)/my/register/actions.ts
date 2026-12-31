"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { readWithAi } from "@/lib/ai";
import { RegisterError, lookupRegister, type RegisterFailure } from "@/lib/buildingRegister";
import { landOf } from "@/lib/geo";
import { pnuOf } from "@/lib/parcels";
import { hit } from "@/lib/rateLimit";
import { requireHome } from "@/lib/auth";
import { buildingOf, draftFromApi, homePatch, isEmptyDraft, otherAddress, tidyDraft, type RegisterDraft } from "@/lib/register";
import { REGISTER_SYSTEM, registerSchema } from "@/lib/registerScan";

const IMAGE = ["image/jpeg", "image/png", "image/webp"] as const;
type ImageMime = (typeof IMAGE)[number];
const MAX_FILES = 4;
const MAX_BYTES = 4 * 1024 * 1024; // Vercel 함수가 받는 본문은 4.5MB까지
/** 타임라인에서 건축물대장으로 넣은 줄을 알아보는 표시 */
const REF = "register";

export type ScanResult = { ok: true; draft: RegisterDraft; otherAddress: string | null } | { ok: false; message: string };

const LOOKUP_MESSAGES: Record<RegisterFailure, string> = {
  off: "건축물대장 연결을 아직 켜지 않았어요.",
  apply: "건축물대장 정보 신청이 아직 끝나지 않았어요.",
  limit: "오늘 건축물대장을 볼 수 있는 횟수를 다 썼어요. 내일 다시 해 주세요.",
  down: "건축물대장이 응답하지 않아요. 잠시 뒤 다시 해 주세요.",
};
export type LookupResult = ScanResult | { ok: false; pick: true; message: string };

/** 주소로 건축물대장을 불러와 값만 돌려줍니다. place가 없으면 등록한 집 주소로 찾고, 지번을 모르면 주소를 골라 달라고 합니다. */
export async function lookupHome(place?: { bcode: string; jibun: string }): Promise<LookupResult> {
  const { user, home } = await requireHome();
  if (!(await hit(`register:${user.id}`, 30, 3600e3))) return { ok: false, message: "너무 자주 불러왔어요. 한 시간 뒤에 다시 해 주세요." };
  const pnu = place ? pnuOf(String(place.bcode), String(place.jibun)) : await landOf(home.address);
  if (!pnu) return { ok: false, pick: true, message: place ? "고른 주소에서 지번을 찾지 못했어요. 다른 주소로 골라 주세요." : "우리 집 주소를 한 번만 골라 주세요. 지번을 알아야 대장을 찾을 수 있어요." };
  try {
    const got = draftFromApi(await lookupRegister(pnu));
    if (!got) return { ok: false, pick: true, message: "이 주소에 등록된 건축물대장이 없어요. 주소가 맞는지 보고 다시 골라 주세요." };
    return { ok: true, draft: got.draft, otherAddress: otherAddress(home.address, got.road) ? got.road : null };
  } catch (e) {
    return { ok: false, message: LOOKUP_MESSAGES[e instanceof RegisterError ? e.reason : "down"] };
  }
}

/** 건축물대장 사진·PDF를 읽어 값만 돌려줍니다. 파일은 저장하지 않습니다. */
export async function scanRegister(fd: FormData): Promise<ScanResult> {
  const { user, home } = await requireHome();
  const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { ok: false, message: "사진이나 PDF를 골라 주세요." };
  if (files.length > MAX_FILES) return { ok: false, message: `한 번에 ${MAX_FILES}개까지 읽을 수 있어요.` };
  if (files.reduce((n, f) => n + f.size, 0) > MAX_BYTES) return { ok: false, message: "파일이 너무 커요. 4MB보다 작게 줄이거나 첫 장만 올려 주세요." };
  if (files.some((f) => f.type !== "application/pdf" && !IMAGE.includes(f.type as ImageMime))) return { ok: false, message: "사진(JPG·PNG)이나 PDF만 읽을 수 있어요." };

  const blocks = await Promise.all(
    files.map(async (f) => {
      const data = Buffer.from(await f.arrayBuffer()).toString("base64");
      return f.type === "application/pdf"
        ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data } }
        : { type: "image" as const, source: { type: "base64" as const, media_type: f.type as ImageMime, data } };
    }),
  );
  const r = await readWithAi({
    userId: user.id,
    kind: "register",
    system: REGISTER_SYSTEM,
    content: [...blocks, { type: "text", text: "이 건축물대장의 값을 옮겨 적어 주세요." }],
    schema: registerSchema,
    effort: "medium",
  });
  if (!r.ok) return { ok: false, message: r.message };
  if (r.data.document !== "register") return { ok: false, message: "건축물대장이 아닌 것 같아요. ‘건축물대장’이라고 적힌 첫 장이 들어 있는지 확인해 주세요." };
  const draft = tidyDraft(r.data);
  if (isEmptyDraft(draft)) return { ok: false, message: "글자를 읽지 못했어요. 밝은 곳에서 한 장씩 반듯하게 다시 찍어 주세요." };
  const theirs = r.data.roadAddress.trim().slice(0, 100);
  return { ok: true, draft, otherAddress: otherAddress(home.address, theirs) ? theirs : null };
}

/**
 * 확인한 값을 저장합니다. rows는 대장을 새로 읽었을 때만 보내며(타임라인에 남길 줄),
 * 다시 읽어 저장하면 지난번에 대장으로 넣은 줄을 바꿔 넣습니다.
 */
export async function saveRegister(input: { draft: unknown; rows: unknown }): Promise<{ ok: boolean; message?: string }> {
  const { home } = await requireHome();
  const draft = tidyDraft(input?.draft);
  const rows = Array.isArray(input?.rows) ? tidyDraft({ changes: input.rows }).changes : null;
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx
      .update(schema.homes)
      .set({ building: isEmptyDraft(draft) ? null : buildingOf(draft), ...homePatch(draft) })
      .where(eq(schema.homes.id, home.id));
    if (!rows) return;
    await tx.delete(schema.timeline).where(and(eq(schema.timeline.homeId, home.id), eq(schema.timeline.refId, REF)));
    if (rows.length)
      await tx.insert(schema.timeline).values(rows.map((r) => ({ homeId: home.id, kind: "construction", title: r.text.slice(0, 120), detail: "건축물대장에서 옮김", refId: REF, date: r.date })));
  });
  revalidatePath("/my", "layout");
  return { ok: true };
}
