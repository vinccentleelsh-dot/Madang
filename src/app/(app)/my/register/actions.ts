"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { readWithAi } from "@/lib/ai";
import { requireHome } from "@/lib/auth";
import { buildingOf, homePatch, isEmptyDraft, otherAddress, tidyDraft, type RegisterDraft } from "@/lib/register";
import { REGISTER_SYSTEM, registerSchema } from "@/lib/registerScan";

const IMAGE = ["image/jpeg", "image/png", "image/webp"] as const;
type ImageMime = (typeof IMAGE)[number];
const MAX_FILES = 4;
const MAX_BYTES = 4 * 1024 * 1024; // Vercel 함수가 받는 본문은 4.5MB까지
/** 타임라인에서 건축물대장으로 넣은 줄을 알아보는 표시 */
const REF = "register";

export type ScanResult = { ok: true; draft: RegisterDraft; otherAddress: string | null } | { ok: false; message: string };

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
