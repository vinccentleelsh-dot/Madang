"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CANDIDATE_KINDS, type ImportResult, importChat, maskText, parseKakao, personNames } from "@/lib/kakaoImport";
import { guideToImport } from "@/lib/guideFile";
import { todayKST } from "@/lib/util";
import { saveImport } from "../actions";
import { Upload } from "lucide-react";

/** 대화 파일은 이 화면(브라우저)에서만 읽어요. 서버에는 가린 후보만 보냅니다. */
export function ImportUploader() {
  const router = useRouter();
  const [res, setRes] = useState<(ImportResult & { label: string }) | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    setErr("");
    setRes(null);
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) return setErr("파일이 너무 커요 (30MB까지)");
    const text = await file.text();
    // 운영진이 정리한 단지 안내 파일(.json)
    if (/\.json$/i.test(file.name) || text.trimStart().startsWith("{")) {
      const g = guideToImport(text, todayKST());
      if (!g || g.candidates.length === 0) return setErr("마당 단지 안내 파일(.json)이 아니거나 내용이 비어 있어요.");
      return setRes(g);
    }
    const r = importChat(text);
    if (r.stats.messages === 0) return setErr("카카오톡 '대화 내보내기'로 저장한 .txt 파일인지 확인해 주세요.");
    const first = text.replace(/^﻿/, "").split(/\r?\n/)[0] ?? "";
    const label = maskText(first.replace(/ 카카오톡 대화.*$/, ""), personNames(parseKakao(text).messages)).text.slice(0, 80);
    setRes({ ...r, label });
  }

  async function send() {
    if (!res) return;
    setBusy(true);
    try {
      const { id } = await saveImport({ label: res.label, stats: res.stats, candidates: res.candidates });
      router.push(`/complex/import/${id}`);
    } catch {
      setErr("저장하지 못했어요. 잠시 뒤 다시 해 주세요.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <label className="btn-primary w-full cursor-pointer">
        <Upload size={18} strokeWidth={1.9} aria-hidden />파일 고르기 (카톡 대화 .txt · 안내 파일 .json)
        <input type="file" accept=".txt,.json,text/plain,application/json" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
      {err && <p className="text-[14px] text-warn">{err}</p>}
      {res && (
        <div className="card space-y-3 p-4">
          <p className="font-bold">{res.label || "대화방"}</p>
          <p className="text-[14px] text-mute">
            {res.stats.source === "guide"
              ? `단지 안내 파일 · 항목 ${res.candidates.length}개`
              : `${res.stats.from} ~ ${res.stats.to} · 메시지 ${res.stats.messages.toLocaleString("ko-KR")}개 · ${res.stats.people}명`}
          </p>
          <ul className="grid grid-cols-2 gap-1.5 text-[14px]">
            {CANDIDATE_KINDS.map((k) => (
              <li key={k.value} className="rounded-lg bg-sand px-3 py-2">
                {k.label} <b>{res.candidates.filter((c) => c.kind === k.value).length}</b>
              </li>
            ))}
          </ul>
          <p className="text-[12px] text-mute">
            {res.stats.source === "guide"
              ? "다음 화면에서 운영진이 하나씩 보고 넣을 것만 골라요."
              : "계좌번호·전화번호·비밀번호·대화에 나온 이름은 가렸어요. 다음 화면에서 운영진이 하나씩 보고 넣을 것만 골라요."}
          </p>
          <button className="btn-primary w-full" onClick={send} disabled={busy}>{busy ? "준비 중…" : `후보 ${res.candidates.length}개 확인하러 가기`}</button>
        </div>
      )}
    </div>
  );
}
