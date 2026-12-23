"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PRODUCT_CATEGORIES, labelOf } from "@/lib/constants";
import {
  IMPORT_FIELDS,
  MAX_IMPORT,
  PRICE_UNITS,
  defaultSheets,
  finishItem,
  planSheets,
  rawProducts,
  readsWell,
  sameKey,
  type ImportField,
  type ImportItem,
  type PriceUnit,
  type RawProduct,
  type SheetPlan,
} from "@/lib/productImport";
import { MAX_CHUNKS, checkAnswer, commonUnit, scanChunks, type ScanAnswer } from "@/lib/productScan";
import type { AiResult } from "@/lib/ai";
import { SheetFileError, readSheetFile, type SheetTable } from "@/lib/sheetFile";
import { cn, won } from "@/lib/util";
import { importProducts } from "../actions";
import { ChevronDown, Download, PencilLine, ScanText, Upload } from "lucide-react";

const NO_PLACE = "공간 안 적힘";
type Edit = Partial<Pick<ImportItem, "name" | "place" | "category">>;

/** 시트 하나에서 찾은 제품. 칸 제목으로 읽었든 AI로 읽었든 모양이 같아요 */
type Source = { name: string; unit: PriceUnit | null; products: RawProduct[] };

const PARALLEL = 3;

async function scanText(text: string): Promise<AiResult<ScanAnswer>> {
  try {
    const res = await fetch("/api/products/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    return (await res.json()) as AiResult<ScanAnswer>;
  } catch {
    return { ok: false, reason: "error", message: "AI로 읽지 못했어요. 잠시 뒤 다시 해 주세요." };
  }
}

/**
 * 엑셀 파일은 이 화면(브라우저)에서 열어요. 우리 양식처럼 칸을 알아볼 수 있는 표는 그대로 읽고,
 * 그렇지 않은 표는 이용자가 'AI로 읽기'를 누르면 글로 바꿔 AI에게 보냅니다(ai가 켜져 있을 때).
 */
export function ImportProducts({ existing, ai }: { existing: string[]; ai: boolean }) {
  const router = useRouter();
  const [fileName, setFileName] = useState("");
  const [tables, setTables] = useState<SheetTable[]>([]);
  const [plans, setPlans] = useState<SheetPlan[]>([]);
  const [scanned, setScanned] = useState<Source[] | null>(null); // AI로 읽은 결과
  const [asking, setAsking] = useState(false); // AI에 보내기 전에 한 번 물어봐요
  const [reading, setReading] = useState<{ done: number; total: number } | null>(null);
  const [missed, setMissed] = useState("");
  const fileNo = useRef(0); // 읽는 중에 다른 파일을 고르면 앞의 결과를 버려요
  const [on, setOn] = useState<number[]>([]);
  const [unit, setUnit] = useState<PriceUnit | null>(null); // null이면 표에 적힌 단위
  const [date, setDate] = useState("");
  const [shared, setShared] = useState(false);
  const [picks, setPicks] = useState<Record<string, boolean>>({}); // 기본값과 다르게 바꾼 줄만
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const known = useMemo(() => new Set(existing), [existing]);
  const sources = useMemo<Source[]>(() => scanned ?? plans.map((p) => ({ name: p.name, unit: p.unit, products: rawProducts(p) })), [scanned, plans]);
  const shownUnit = unit ?? sources[on[0]]?.unit ?? "won";

  const items = useMemo(
    () =>
      on.flatMap((i) => sources[i].products.map((p, n) => finishItem(p, unit ?? sources[i].unit ?? "won", `${i}:${n}`))).map((it) => {
        const e = edits[it.key];
        return { ...it, ...e, purchasedAt: it.purchasedAt ?? (date || null) };
      }),
    [sources, on, unit, date, edits],
  );
  const rows = items.map((it) => {
    const dup = known.has(sameKey(it));
    return { it, dup, picked: picks[it.key] ?? !dup };
  });
  const byPlace = new Map<string, typeof rows>();
  for (const r of rows) byPlace.set(r.it.place || NO_PLACE, [...(byPlace.get(r.it.place || NO_PLACE) ?? []), r]);
  const groups = [...byPlace];
  const picked = rows.filter((r) => r.picked);
  const dups = rows.filter((r) => r.dup).length;
  const sample = items.find((it) => it.price);
  const looksSmall = unit == null && sources[on[0]]?.unit == null && sample != null && Math.max(...items.map((it) => it.price ?? 0)) < 100_000;

  function startOver() {
    setErr("");
    setMissed("");
    setScanned(null);
    setAsking(false);
    setReading(null);
    setPicks({});
    setEdits({});
    setEditing(null);
    setUnit(null);
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    fileNo.current++;
    startOver();
    setTables([]);
    setPlans([]);
    if (file.size > 10 * 1024 * 1024) return setErr("파일이 너무 커요 (10MB까지). 제품 목록만 따로 저장해서 올려 주세요.");
    try {
      const read = readSheetFile(file.name, new Uint8Array(await file.arrayBuffer()));
      const found = planSheets(read);
      setFileName(file.name);
      if (ai && !readsWell(found) && read.some((t) => t.rows.some((row) => row.some(Boolean)))) {
        showPlans(read, found);
        return setAsking(true);
      }
      if (found.length === 0) return setErr("표에서 제품을 찾지 못했어요. 첫 줄에 '공간', '제품명' 같은 제목이 있는지 확인해 주세요.");
      showPlans(read, found);
    } catch (e) {
      setErr(e instanceof SheetFileError ? e.message : "파일을 읽지 못했어요. 엑셀에서 .xlsx로 다시 저장해서 올려 주세요.");
    }
  }

  function showPlans(read: SheetTable[], found: SheetPlan[]) {
    setTables(read);
    setPlans(found);
    setOn(defaultSheets(found));
  }

  /** 표를 조각내 AI로 읽습니다. 하나도 못 읽으면 칸 제목으로 읽은 결과를 보여 줘요. */
  async function scan(read: SheetTable[], found: SheetPlan[]) {
    const no = ++fileNo.current;
    startOver();
    const chunks = scanChunks(read);
    const giveUp = (message: string) => {
      setReading(null);
      showPlans(read, found);
      if (found.length) setMissed(`${message} 아래에서 칸을 직접 고를 수도 있어요.`);
      else setErr(message);
    };
    if (chunks.length === 0) return giveUp("표에 내용이 없어요.");
    if (chunks.length > MAX_CHUNKS) return giveUp("표가 커서 AI로 한 번에 읽을 수 없어요. 제품이 있는 시트만 따로 저장해서 올려 주세요.");
    setReading({ done: 0, total: chunks.length });

    const answers: (ScanAnswer | null)[] = chunks.map(() => null);
    let next = 0;
    let done = 0;
    let stop = false; // 횟수를 다 썼으면 남은 조각은 보내지 않아요
    let message = "";
    const work = async () => {
      while (next < chunks.length && !stop && no === fileNo.current) {
        const i = next++;
        let res = await scanText(chunks[i].text);
        if (!res.ok && (res.reason === "unreadable" || res.reason === "error")) res = await scanText(chunks[i].text);
        if (res.ok) answers[i] = res.data;
        else {
          message = res.message;
          if (res.reason === "limit" || res.reason === "off") stop = true;
        }
        if (no === fileNo.current) setReading({ done: ++done, total: chunks.length });
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, work));
    if (no !== fileNo.current) return;

    const result = read.map<Source>((t, sheet) => {
      const mine = chunks.flatMap((c, i) => (c.sheet === sheet && answers[i] ? [{ c, a: answers[i] }] : []));
      return { name: t.name, unit: commonUnit(mine.map((x) => x.a.unit)), products: mine.flatMap((x) => checkAnswer(x.a, x.c, t.rows)) };
    });
    if (result.every((x) => x.products.length === 0)) return giveUp(message || "AI가 표에서 제품을 찾지 못했어요. 제품이 있는 표인지 확인해 주세요.");
    const lost = chunks.filter((_, i) => !answers[i]);
    if (lost.length) setMissed(`${lost.map((c) => `${read[c.sheet].name} ${c.from}~${c.to}행`).join(", ")}은 읽지 못했어요. ${message}`);
    setReading(null);
    setTables(read);
    setPlans(found);
    setScanned(result);
    setOn(result.flatMap((x, i) => (x.products.length ? [i] : [])));
  }

  function setColumn(sheet: number, field: ImportField, col: string) {
    setPlans(plans.map((p, i) => (i === sheet ? { ...p, map: { ...p.map, [field]: col === "" ? undefined : Number(col) } } : p)));
    // 줄 내용이 바뀌므로 그 표에서 고친 것은 처음으로 돌려요
    const keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith(`${sheet}:`)));
    setEdits(keep(edits));
    setPicks(keep(picks));
  }

  const edit = (key: string, e: Edit) => setEdits({ ...edits, [key]: { ...edits[key], ...e } });

  async function send() {
    if (picked.some((r) => !r.it.name.trim())) return setErr("이름이 빈 제품이 있어요. 이름을 적거나 체크를 풀어 주세요.");
    setBusy(true);
    setErr("");
    try {
      const res = await importProducts({
        shared,
        items: picked.map(({ it }) => ({
          name: it.name, place: it.place, category: it.category, brand: it.brand, model: it.model, spec: it.spec,
          shop: it.shop, qty: it.qty, price: it.price, purchasedAt: it.purchasedAt, url: it.url, memo: it.memo,
        })),
      });
      if ("id" in res) return router.push(`/products?import=${res.id}`);
      setErr(res.error);
    } catch {
      setErr("등록하지 못했어요. 잠시 뒤 다시 해 주세요.");
    }
    setBusy(false);
  }

  const fileInput = (
    <input
      type="file"
      accept=".xlsx,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
      className="sr-only"
      onChange={(e) => {
        pick(e.target.files?.[0]);
        e.target.value = ""; // 같은 파일을 고쳐서 다시 골라도 읽도록
      }}
    />
  );

  if (reading) {
    return (
      <section className="card space-y-4 p-5" role="status">
        <div className="flex items-center gap-3.5">
          <span className="icon-tile size-11"><ScanText size={21} strokeWidth={1.8} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">AI가 표를 읽고 있어요</p>
            <p className="truncate text-[13px] text-mute">{fileName}</p>
          </div>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-sand">
          <div className="h-full rounded-full bg-moss-600 transition-[width] duration-500" style={{ width: `${Math.max(6, (reading.done / reading.total) * 100)}%` }} />
        </div>
        <p className="text-[13px] text-mute">{reading.total}묶음 가운데 {reading.done}묶음을 읽었어요. 다 읽을 때까지 이 화면을 열어 두세요.</p>
      </section>
    );
  }

  if (asking) {
    return (
      <section className="card space-y-4 p-5">
        <div className="flex items-center gap-3.5">
          <span className="icon-tile size-11"><ScanText size={21} strokeWidth={1.8} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">우리 양식과 모양이 다른 표예요</p>
            <p className="truncate text-[13px] text-mute">{fileName}</p>
          </div>
        </div>
        <p className="text-[14px]">AI가 표를 읽고 제품을 찾아 드려요. 등록하기 전에 결과를 확인할 수 있어요.</p>
        <p className="text-[13px] text-mute">표의 내용이 미국에 있는 AI 회사(Anthropic)로 전달돼요. 비밀번호나 계좌번호가 있으면 지우고 다시 올려 주세요.</p>
        <button type="button" className="btn-primary w-full" onClick={() => scan(tables, plans)}><ScanText size={18} strokeWidth={1.9} aria-hidden />AI로 읽기</button>
        <div className="flex gap-2">
          <label className="btn-ghost flex-1 cursor-pointer">
            다른 파일
            {fileInput}
          </label>
          {plans.length > 0 && <button type="button" className="btn-ghost flex-1" onClick={() => setAsking(false)}>칸을 직접 고르기</button>}
        </div>
      </section>
    );
  }

  if (plans.length === 0 && !scanned) {
    return (
      <div className="space-y-3">
        <section className="card space-y-2 p-4 text-[14px]">
          <p className="font-bold">집에 있는 제품을 표 하나로</p>
          <ol className="list-decimal space-y-1 pl-5">
            {ai ? (
              <li>가지고 있는 엑셀 표를 그대로 올리세요. 칸 이름이나 순서가 달라도 AI가 읽어요.</li>
            ) : (
              <li>엑셀 첫 줄에 공간, 제품명, 모델번호, 구매처, 금액 같은 제목이 있으면 돼요.</li>
            )}
            <li>아래에서 파일을 고르면 공간별로 나눠서 보여 드려요.</li>
            <li>넣을 것만 확인하고 등록해요. 잘못 넣어도 한 번에 되돌릴 수 있어요.</li>
          </ol>
          <p className="text-[12px] text-mute">
            {ai
              ? "우리 양식으로 적은 표는 이 기기 안에서만 읽어요. 모양이 다른 표는 먼저 물어본 뒤에 AI로 읽어요."
              : "파일은 이 기기 안에서만 읽어요. 고른 제품만 내 기록에 저장돼요."}
          </p>
        </section>
        <label className="btn-primary w-full cursor-pointer">
          <Upload size={18} strokeWidth={1.9} aria-hidden />엑셀 파일 고르기
          {fileInput}
        </label>
        <a href="/product-import-template.xlsx" download="마당 제품 목록 양식.xlsx" className="btn-ghost w-full">
          <Download size={17} strokeWidth={1.9} aria-hidden />빈 양식 내려받기
        </a>
        {err && <p className="text-[14px] text-warn" role="alert">{err}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <section className="card space-y-4 p-4">
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 truncate font-bold">{fileName}</p>
          <label className="shrink-0 cursor-pointer text-[13px] font-semibold text-moss-700">다른 파일{fileInput}</label>
        </div>

        {scanned && (
          <p className="flex items-start gap-2 text-[13px] text-mute">
            <ScanText size={16} strokeWidth={1.9} className="mt-0.5 shrink-0 text-moss-700" aria-hidden />
            AI가 읽은 결과예요. 빠지거나 잘못 읽은 제품이 없는지 표와 견줘 보세요.
          </p>
        )}
        {missed && <p className="text-[13px] text-warn" role="alert">{missed}</p>}

        {sources.length > 1 && (
          <div>
            <p className="label">가져올 시트</p>
            <div className="flex flex-wrap gap-1.5">
              {sources.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={on.includes(i)}
                  className={on.includes(i) ? "chip-on" : "chip"}
                  onClick={() => setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i].sort((a, b) => a - b))}
                >
                  {p.name} {p.products.length}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <p className="label">표에 적힌 금액 단위</p>
          <div className="flex flex-wrap gap-1.5">
            {PRICE_UNITS.map((u) => (
              <button key={u.value} type="button" aria-pressed={shownUnit === u.value} className={shownUnit === u.value ? "chip-on" : "chip"} onClick={() => setUnit(u.value)}>{u.label}</button>
            ))}
          </div>
          {sample && <p className="mt-2 text-[13px] text-mute">예: {sample.name} → {won(sample.price)}</p>}
          {looksSmall && <p className="mt-1 text-[13px] text-warn">금액이 작아 보여요. 혹시 천원 단위로 적은 표인가요?</p>}
        </div>

        <div>
          <label className="label" htmlFor="import-date">산 날짜 (표에 날짜가 없는 제품에 넣어요)</label>
          <input id="import-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          <p className="mt-1.5 text-[12px] text-mute">모르면 비워 두세요. 나중에 제품마다 적을 수 있어요.</p>
        </div>

        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-moss-600" />
          <span>
            <span className="block text-[14px] font-semibold">이웃 제품 찾기에도 보이기</span>
            <span className="text-[12px] text-mute">꺼 두면 나만 봐요. CCTV나 잠금장치가 있으면 꺼 두는 게 좋아요.</span>
          </span>
        </label>

        {scanned ? (
          plans.length > 0 && (
            <button type="button" className="text-[13px] font-semibold text-moss-700" onClick={() => { startOver(); showPlans(tables, plans); }}>AI 없이 칸을 직접 고르기</button>
          )
        ) : (
          <>
            <details open={plans.some((p, i) => on.includes(i) && !p.recognized) || undefined}>
              <summary className="cursor-pointer text-[13px] font-semibold text-moss-700">표의 칸이 잘못 들어갔나요?</summary>
              {on.map((i) => (
                <div key={i} className="mt-3 space-y-2">
                  {plans.length > 1 && <p className="text-[13px] font-semibold">{plans[i].name}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    {IMPORT_FIELDS.map((f) => (
                      <label key={f.value} className="text-[12px] text-mute">
                        {f.label}
                        <select className="input mt-1 !px-3 !py-2 text-[14px]" value={plans[i].map[f.value] ?? ""} onChange={(e) => setColumn(i, f.value, e.target.value)}>
                          <option value="">없음</option>
                          {plans[i].headers.map((h, c) => (h ? <option key={c} value={c}>{h}</option> : null))}
                        </select>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </details>
            {ai && (
              <button type="button" className="btn-ghost w-full" onClick={() => scan(tables, plans)}><ScanText size={17} strokeWidth={1.9} aria-hidden />AI로 다시 읽기</button>
            )}
          </>
        )}
      </section>

      {rows.length === 0 ? (
        <p className="card p-4 text-[14px] text-mute">
          {on.length === 0 ? "가져올 시트를 골라 주세요." : "위에서 '제품명'이나 '품목'이 어느 칸인지 골라 주세요."}
        </p>
      ) : (
        <p className="text-[13px] text-mute">
          공간 {groups.length}곳, 제품 {rows.length}개를 찾았어요.{dups > 0 && ` 이미 기록한 ${dups}개는 체크를 풀어 뒀어요.`}
        </p>
      )}

      {groups.map(([place, list], gi) => {
        const n = list.filter((r) => r.picked).length;
        return (
          <details key={place} className="card group" open={gi === 0 || undefined}>
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-moss-600"
                aria-label={`${place} 모두 고르기`}
                checked={n === list.length}
                ref={(el) => { if (el) el.indeterminate = n > 0 && n < list.length; }}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setPicks({ ...picks, ...Object.fromEntries(list.map((r) => [r.it.key, e.target.checked])) })}
              />
              <span className="flex-1 font-bold">{place}</span>
              <span className="text-[13px] text-mute">{n === list.length ? `${n}개` : `${list.length}개 중 ${n}개`}</span>
              <ChevronDown size={18} className="shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="divide-y divide-line border-t border-line">
              {list.map(({ it, dup, picked: isOn }) => (
                <li key={it.key} className="px-4 py-3">
                  <div className="flex items-start gap-3">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-moss-600" checked={isOn} onChange={(e) => setPicks({ ...picks, [it.key]: e.target.checked })} />
                      <span className={cn("min-w-0 flex-1", !isOn && "opacity-50")}>
                        <span className="block break-words text-[15px] font-semibold">{it.name}</span>
                        <span className="block break-words text-[12px] text-mute">
                          {[labelOf(PRODUCT_CATEGORIES, it.category), it.model, it.spec, it.shop, it.qty && `수량 ${it.qty}`, won(it.price)].filter(Boolean).join(" · ")}
                        </span>
                        {dup && <span className="text-[12px] font-semibold text-moss-700">이미 기록했어요</span>}
                      </span>
                    </label>
                    <button type="button" className="-m-2 shrink-0 p-2 text-faint" aria-label={`${it.name} 고치기`} aria-expanded={editing === it.key} onClick={() => setEditing(editing === it.key ? null : it.key)}>
                      <PencilLine size={17} strokeWidth={1.9} aria-hidden />
                    </button>
                  </div>
                  {editing === it.key && <EditRow it={it} onSave={(e) => { edit(it.key, e); setEditing(null); }} />}
                </li>
              ))}
            </ul>
          </details>
        );
      })}

      {rows.length > 0 && (
        <div className="sticky bottom-24 z-10 pc:bottom-6 space-y-2">
          {err && <p className="card px-4 py-3 text-[14px] text-warn" role="alert">{err}</p>}
          {picked.length > MAX_IMPORT && <p className="card px-4 py-3 text-[14px] text-warn">한 번에 {MAX_IMPORT}개까지 등록할 수 있어요. 나눠서 올려 주세요.</p>}
          <button type="button" className="btn-primary w-full" disabled={busy || picked.length === 0 || picked.length > MAX_IMPORT} onClick={send}>
            {busy ? "등록하는 중…" : picked.length ? `제품 ${picked.length}개 등록하기` : "넣을 제품을 골라 주세요"}
          </button>
        </div>
      )}
    </div>
  );
}

function EditRow({ it, onSave }: { it: ImportItem; onSave: (e: Edit) => void }) {
  const [name, setName] = useState(it.name);
  const [place, setPlace] = useState(it.place ?? "");
  const [category, setCategory] = useState(it.category);
  return (
    <div className="mt-3 space-y-2 pl-8">
      <input className="input !py-2.5" aria-label="제품명" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <input className="input !py-2.5" aria-label="공간" placeholder="공간" value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} />
        <select className="input !py-2.5" aria-label="분류" value={category} onChange={(e) => setCategory(e.target.value)}>
          {PRODUCT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>
      <button type="button" className="btn-soft w-full !py-2.5" disabled={!name.trim()} onClick={() => onSave({ name: name.trim(), place: place.trim() || null, category })}>확인</button>
    </div>
  );
}
