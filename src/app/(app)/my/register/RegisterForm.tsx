"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Download, FileText, MapPin, ScanLine } from "lucide-react";
import { AddressPicker } from "@/components/AddressPicker";
import { STRUCTURES, labelOf } from "@/lib/constants";
import { REGISTER_FIELDS, homePatch, tidyDraft, timelineOf, type RegisterChange, type RegisterDraft } from "@/lib/register";
import { fitFiles } from "@/lib/shrinkImage";
import { cn } from "@/lib/util";
import { lookupHome, saveRegister, scanRegister, type LookupResult } from "./actions";

const MAX_FILES = 4;
const LIMIT = 4 * 1024 * 1024 - 64 * 1024;
const EMPTY = tidyDraft({});

type Home = { builtYear: number | null; areaM2: number | null; structure: string; structureLabel: string };

/** autoLoad: 내 집에서 단추를 눌러 왔으면 바로 불러와요 */
export function RegisterForm({ canScan, canLoad, autoLoad, address, saved, home }: { canScan: boolean; canLoad: boolean; autoLoad: boolean; address: string; saved: RegisterDraft | null; home: Home }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<RegisterDraft | null>(saved ?? (canScan || canLoad ? null : EMPTY));
  const [scanned, setScanned] = useState<"file" | "address" | false>(false);
  const [pick, setPick] = useState("");
  const [other, setOther] = useState<string | null>(null);
  const [skip, setSkip] = useState<string[]>([]); // 타임라인에 넣지 않을 줄
  const [busy, setBusy] = useState<"load" | "scan" | "save" | null>(canLoad && autoLoad ? "load" : null);
  const [err, setErr] = useState("");

  function put(r: LookupResult & { ok: true }, from: "file" | "address") {
    setDraft(r.draft);
    setOther(r.otherAddress);
    setSkip([]);
    setScanned(from);
  }

  async function load(place?: { bcode: string; jibun: string }) {
    setErr("");
    setPick("");
    setBusy("load");
    try {
      const r = await lookupHome(place);
      if (r.ok) put(r, "address");
      else if ("pick" in r) setPick(r.message);
      else setErr(r.message);
    } catch {
      setErr("불러오지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.");
    } finally {
      setBusy(null);
    }
  }
  const first = useRef(() => canLoad && autoLoad && load());
  useEffect(() => void first.current(), []);

  async function scan(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (input.current) input.current.value = "";
    if (files.length === 0) return;
    setErr("");
    if (files.length > MAX_FILES) return setErr(`한 번에 ${MAX_FILES}개까지 읽을 수 있어요.`);
    setBusy("scan");
    try {
      const fitted = await fitFiles(files, LIMIT);
      if (fitted === "unreadable") return setErr("열 수 없는 파일이 있어요. JPG·PNG 사진이나 PDF로 올려 주세요.");
      if (fitted === "too-big") return setErr("파일이 너무 커요. 4MB보다 작은 PDF나 첫 장 사진만 올려 주세요.");
      const fd = new FormData();
      for (const f of fitted) fd.append("file", f);
      const r = await scanRegister(fd);
      if (!r.ok) return setErr(r.message);
      put(r, "file");
    } catch {
      setErr("읽지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  const clean = draft && tidyDraft(draft);
  const rows = scanned && clean ? timelineOf(clean) : [];
  const rowKey = (r: RegisterChange) => `${r.date} ${r.text}`;
  const patch = clean ? homePatch(clean) : {};
  const diffs = [
    patch.builtYear != null && patch.builtYear !== home.builtYear && ["준공연도", home.builtYear ? `${home.builtYear}년` : "비어 있음", `${patch.builtYear}년`],
    patch.areaM2 != null && patch.areaM2 !== home.areaM2 && ["면적", home.areaM2 ? `${home.areaM2}㎡` : "비어 있음", `${patch.areaM2}㎡`],
    patch.structure && patch.structure !== home.structure && ["구조", home.structureLabel, labelOf(STRUCTURES, patch.structure)],
  ].filter((x): x is string[] => !!x);

  async function save() {
    if (!clean) return;
    // 적었는데 숫자·날짜로 읽히지 않는 칸은 조용히 지우지 않고 알려 줘요
    const bad = REGISTER_FIELDS.filter((f) => draft![f.key].trim() && !clean[f.key] && f.kind !== "text");
    if (bad.length) return setErr(`${bad.map((f) => f.label).join(", ")} 칸을 다시 확인해 주세요. 날짜는 2019-05-14처럼 적어요.`);
    setErr("");
    setBusy("save");
    try {
      const r = await saveRegister({ draft: clean, rows: scanned ? rows.filter((x) => !skip.includes(rowKey(x))) : null });
      if (!r.ok) return setErr(r.message ?? "저장하지 못했어요. 다시 해 주세요.");
      router.push("/my");
    } catch {
      setErr("저장하지 못했어요. 다시 해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {canLoad && (
        <section className="card space-y-3 p-5">
          <div className="flex items-start gap-3.5">
            <span className="icon-tile size-11"><MapPin size={21} strokeWidth={1.8} aria-hidden /></span>
            <div className="min-w-0">
              <p className="font-bold">우리 집 주소로 불러오기</p>
              <p className="mt-1 text-[14px] leading-relaxed text-mute">{address}</p>
            </div>
          </div>
          {pick ? (
            <>
              <p role="status" className="text-[14px] leading-relaxed">{pick}</p>
              <AddressPicker q={address} label="주소 고르기" disabled={busy != null} onPick={(p) => load({ bcode: p.bcode, jibun: p.jibun })} />
            </>
          ) : (
            <button type="button" className={cn(draft ? "btn-ghost" : "btn-primary", "w-full")} disabled={busy != null} onClick={() => load()}>
              <Download size={18} strokeWidth={1.9} aria-hidden />
              {busy === "load" ? "건축물대장을 불러오는 중…" : draft ? "다시 불러오기" : "건축물대장 불러오기"}
            </button>
          )}
          <p className="text-[13px] leading-relaxed text-mute">국토교통부 건축물대장에서 준공일, 면적, 구조, 층별 용도를 가져와요. 소유자 이름은 가져오지 않아요.</p>
        </section>
      )}

      {canScan && (
        <section className="card space-y-3 p-5">
          <div className="flex items-start gap-3.5">
            <span className="icon-tile size-11"><FileText size={21} strokeWidth={1.8} aria-hidden /></span>
            <div>
              <p className="font-bold">{canLoad ? "사진이나 PDF로 읽기" : draft ? "대장을 다시 읽기" : "올리면 집 정보를 채워 드려요"}</p>
              <p className="mt-1 text-[14px] leading-relaxed text-mute">준공일, 면적, 구조, 지붕, 층별 용도까지 읽어요. 저장하기 전에 고칠 수 있어요.</p>
            </div>
          </div>
          <button type="button" className={cn(draft || canLoad ? "btn-ghost" : "btn-primary", "w-full")} disabled={busy != null} onClick={() => input.current?.click()}>
            <ScanLine size={18} strokeWidth={1.9} aria-hidden />
            {busy === "scan" ? "읽는 중이에요. 30초쯤 걸려요" : "사진이나 PDF 고르기"}
          </button>
          <input ref={input} type="file" accept="image/*,application/pdf" multiple className="hidden" aria-label="건축물대장 파일" onChange={(e) => scan(e.target.files)} />
          <p className="text-[13px] leading-relaxed text-mute">
            여러 장이면 {MAX_FILES}개까지 한꺼번에 고르세요. 파일은 글자를 읽으려고 AI 회사 Anthropic(미국)에 보내고, 마당에는 저장하지 않아요. 소유자 이름과 주민등록번호는 필요 없으니 가리고 올려도 돼요.
          </p>
        </section>
      )}

      {err && <p role="alert" className="rounded-xl bg-sand px-4 py-3 text-[14px] font-semibold text-warn">{err}</p>}

      {draft && (
        <section className={cn("space-y-5", (busy === "scan" || busy === "load") && "pointer-events-none opacity-50")}>
          {scanned && <p role="status" className="rounded-xl bg-ink px-4 py-3 text-[14px] font-semibold text-white">{scanned === "address" ? "건축물대장을 불러왔어요. 우리 집이 맞는지 보고 아래에서 저장해 주세요." : "대장을 읽었어요. 원본과 맞는지 보고 저장해 주세요."}</p>}
          {other && <p className="rounded-xl bg-sand px-4 py-3 text-[14px] text-warn">대장의 주소가 등록한 집 주소와 달라요. 우리 집 대장이 맞는지 확인해 주세요. 대장 주소: {other}</p>}

          <div className="card grid grid-cols-2 gap-x-3 gap-y-4 p-5">
            {REGISTER_FIELDS.map((f) => (
              <div key={f.key} className={cn(f.kind === "text" && "col-span-2")}>
                <label className="label" htmlFor={f.key}>{f.label}{"unit" in f && ` (${f.unit})`}</label>
                <input
                  id={f.key}
                  className="input"
                  inputMode={f.kind === "text" ? undefined : f.kind === "int" ? "numeric" : f.kind === "number" ? "decimal" : undefined}
                  placeholder={scanned ? (scanned === "file" ? "못 읽었어요" : "대장에 없어요") : f.kind === "date" ? "2019-05-14" : undefined}
                  maxLength={80}
                  value={draft[f.key]}
                  onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                />
              </div>
            ))}
          </div>

          {draft.floors.length > 0 && (
            <div>
              <h2 className="section-title mb-2">층별 용도</h2>
              <ul className="card divide-y divide-line">
                {draft.floors.map((x, i) => (
                  <li key={i} className="flex items-center gap-3 px-4 py-3 text-[14px]">
                    <span className="flex-1">
                      <span className="block font-semibold">{[x.building, x.floor].filter(Boolean).join(" ")}</span>
                      <span className="text-[13px] text-mute">{[x.use, x.structure, x.area && `${x.area}㎡`].filter(Boolean).join(" · ")}</span>
                    </span>
                    <button type="button" className="text-[13px] text-mute" aria-label={`${x.building} ${x.floor} 빼기`} onClick={() => setDraft({ ...draft, floors: draft.floors.filter((_, j) => j !== i) })}>빼기</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {rows.length > 0 && (
            <div>
              <h2 className="section-title mb-2">타임라인에 남길 기록</h2>
              <ul className="card divide-y divide-line">
                {rows.map((r, i) => (
                  <li key={i}>
                    <label className="flex items-start gap-3 px-4 py-3 text-[14px]">
                      <input
                        type="checkbox"
                        className="mt-0.5 size-4 accent-ink"
                        checked={!skip.includes(rowKey(r))}
                        onChange={(e) => setSkip(e.target.checked ? skip.filter((k) => k !== rowKey(r)) : [...skip, rowKey(r)])}
                      />
                      <span className="flex-1">{r.text}</span>
                      <span className="text-[12px] text-mute">{r.date.replaceAll("-", ".")}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {diffs.length > 0 && (
            <div className="rounded-2xl bg-sand px-4 py-3.5 text-[13px] leading-relaxed text-ink">
              <p className="font-semibold">저장하면 내 집 정보도 이렇게 바뀌어요</p>
              {diffs.map(([k, a, b]) => <p key={k}>{k}: {a}에서 {b}로</p>)}
            </div>
          )}

          <button type="button" className="btn-primary w-full" disabled={busy != null} onClick={save}>{busy === "save" ? "저장 중…" : "저장"}</button>
        </section>
      )}
    </>
  );
}
