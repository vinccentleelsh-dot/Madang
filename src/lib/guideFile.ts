/**
 * 운영진이 정리한 '단지 안내 파일'(.json)을 가져오기 후보로 바꿉니다.
 * 카톡 대화와 같은 확인 화면을 거쳐 들어가므로, 운영진이 하나씩 보고 넣을 수 있어요.
 * 브라우저에서도 돌아가야 하므로 서버 전용 모듈을 import하지 마세요.
 */
import type { Candidate, CandidateKind, ImportResult } from "./kakaoImport";

export const GUIDE_FORMAT = "madang-complex-guide";

type GuideEntry = {
  kind: string;
  title: string;
  body?: string;
  fields?: Record<string, unknown>;
  status?: string;
  date?: string;
  amount?: number;
};

const KINDS = new Set<CandidateKind>(["wiki", "vendor", "equipment", "doc", "todo"]);
export const ITEM_STATUSES = new Set(["have", "elsewhere", "outdated", "missing", "in", "out", "open", "done"]);

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** 안내 파일의 칸 값을 문자열로만 남깁니다 */
export function cleanFields(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 10)) {
    if (!/^[a-zA-Z]{1,20}$/.test(k)) continue;
    if (typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, 300);
    else if (typeof v === "number") out[k] = String(v);
  }
  return out;
}

/** 파일 내용이 단지 안내 파일이면 후보로, 아니면 null */
export function guideToImport(text: string, today: string): (ImportResult & { label: string }) | null {
  let data: { format?: string; label?: string; items?: GuideEntry[] };
  try {
    data = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return null;
  }
  if (!data || data.format !== GUIDE_FORMAT || !Array.isArray(data.items)) return null;
  const seen = new Set<string>();
  const candidates: Candidate[] = [];
  data.items.forEach((e, i) => {
    if (!e || !KINDS.has(e.kind as CandidateKind) || typeof e.title !== "string" || !e.title.trim()) return;
    const key = `guide:${e.kind}:${i}:${e.title.slice(0, 40)}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({
      key,
      kind: e.kind as CandidateKind,
      title: e.title.trim().slice(0, 200),
      body: typeof e.body === "string" ? e.body.slice(0, 3000) : "",
      date: isDate(e.date) ? e.date : today,
      amount: typeof e.amount === "number" && Number.isFinite(e.amount) ? e.amount : undefined,
      fields: cleanFields(e.fields),
      itemStatus: typeof e.status === "string" && ITEM_STATUSES.has(e.status) ? e.status : undefined,
    });
  });
  return {
    label: String(data.label ?? "단지 안내 파일").slice(0, 80),
    stats: { source: "guide", items: candidates.length, messages: 0, people: 0, from: "", to: "", skipped: 0 } as ImportResult["stats"],
    candidates,
  };
}
