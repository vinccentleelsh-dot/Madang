"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Download, PencilLine, Upload } from "lucide-react";
import {
  KIND_FIELDS,
  MAX_SHEET_ROWS,
  SHEET_KINDS,
  applyEdit,
  buildRows,
  changeKind,
  checkRows,
  droppedHeaders,
  hasMoney,
  planComplexSheets,
  type ComplexPlan,
  type RowEdit,
  type SheetKind,
  type SheetRow,
  type UnitRef,
} from "@/lib/complexSheet";
import { labelOf } from "@/lib/constants";
import { PRICE_UNITS, type PriceUnit } from "@/lib/productImport";
import { SheetFileError, readSheetFile } from "@/lib/sheetFile";
import { cn, shortDate, won } from "@/lib/util";
import { importComplexSheet } from "../../actions";

type Sheet = { plan: ComplexPlan; on: boolean; unit: PriceUnit; fundKey: string };

const STATUS: Partial<Record<SheetKind, Record<string, string>>> = {
  unit: { occupied: "입주", empty: "미입주" },
  due: { paid: "납부", unpaid: "미납" },
  ledger: { in: "들어온 돈", out: "나간 돈" },
  doc: { have: "있음", elsewhere: "다른 곳에 있음", outdated: "실제와 다름", missing: "없음 · 찾는 중" },
  decision: { decided: "결정됨", done: "완료", rejected: "하지 않기로" },
  todo: { open: "남음", done: "끝남" },
};

/** 한 줄 아래에 작게 보여 줄 내용 */
function detail(r: SheetRow) {
  const { fields: x } = r;
  const parts =
    r.kind === "unit" ? [x.jibun && `지번 ${x.jibun}`, x.road, x.contact === "no" && "연락처 없음"]
    : r.kind === "due" ? [`${x.year}년`]
    : r.kind === "vendor" ? [x.contact, x.work, x.lastJob, x.amount, x.warrantyUntil && `보증 ${shortDate(x.warrantyUntil)}까지`]
    : r.kind === "equipment" ? [x.location, x.caution]
    : r.kind === "doc" ? [x.where, x.holder && `원본 ${x.holder}`]
    : r.kind === "decision" ? [x.decision, x.yes && `찬성 ${x.yes}`, x.no && `반대 ${x.no}`]
    : r.kind === "todo" ? [x.owner]
    : [];
  return [r.status && STATUS[r.kind]?.[r.status], r.date && shortDate(r.date), r.amount && won(r.amount), ...parts].filter(Boolean).join(" · ");
}

/** 엑셀 파일은 이 화면(브라우저)에서만 읽어요. 서버에는 고른 줄만 보냅니다. */
export function SheetImport({ known, units, funds, thisYear }: { known: string[]; units: UnitRef[]; funds: { key: string; name: string }[]; thisYear: number }) {
  const router = useRouter();
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [year, setYear] = useState(thisYear);
  const [picks, setPicks] = useState<Record<string, boolean>>({}); // 기본값과 다르게 바꾼 줄만
  const [edits, setEdits] = useState<Record<string, RowEdit>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const knownSet = useMemo(() => new Set(known), [known]);
  const bySheet = useMemo(() => {
    const lists = sheets.map((s, i) =>
      s.on ? buildRows(s.plan, { sheetKey: String(i), unit: s.unit, year, fundKey: s.fundKey, funds }).map((r) => applyEdit(r, edits[r.key])) : [],
    );
    const checked = checkRows(lists.flat(), knownSet, units);
    return lists.map((_, i) => checked.filter((r) => r.key.startsWith(`${i}:`)));
  }, [sheets, year, edits, knownSet, units, funds]);

  const isPicked = (r: SheetRow) => !r.problem && (picks[r.key] ?? !r.hold);
  const rows = bySheet.flat();
  const picked = rows.filter(isPicked);
  const needsYear = sheets.some((s) => s.on && s.plan.year == null && ["due", "ledger", "decision", "todo", "notice"].includes(s.plan.kind));

  async function pick(file: File | undefined) {
    if (!file) return;
    setErr("");
    setSheets([]);
    setPicks({});
    setEdits({});
    setEditing(null);
    if (file.size > 10 * 1024 * 1024) return setErr("파일이 너무 커요 (10MB까지). 필요한 시트만 따로 저장해서 올려 주세요.");
    try {
      const plans = planComplexSheets(readSheetFile(file.name, new Uint8Array(await file.arrayBuffer())));
      if (plans.length === 0) return setErr("표를 찾지 못했어요. 첫 줄에 '업체 이름', '전화번호' 같은 제목이 있는지 확인해 주세요.");
      const fundFor = (name: string) => funds.find((f) => name.includes(f.name) || (/조합/.test(name) && /조합/.test(f.name)) || (/입주/.test(name) && /입주/.test(f.name)))?.key ?? funds[0]?.key ?? "residents";
      setFileName(file.name);
      setSheets(plans.map((plan) => ({ plan, on: plan.recognized, unit: plan.unit ?? "won", fundKey: fundFor(plan.name) })));
    } catch (e) {
      setErr(e instanceof SheetFileError ? e.message : "파일을 읽지 못했어요. 엑셀에서 .xlsx로 다시 저장해서 올려 주세요.");
    }
  }

  /** 시트 설정을 바꿔요. 줄 내용이 달라지면 그 시트에서 고친 것은 처음으로 돌립니다. */
  function change(i: number, next: Partial<Sheet>, reset = true) {
    setSheets(sheets.map((s, x) => (x === i ? { ...s, ...next } : s)));
    if (!reset) return;
    const keep = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith(`${i}:`)));
    setEdits(keep(edits));
    setPicks(keep(picks));
    setEditing(null);
  }

  async function send() {
    setBusy(true);
    setErr("");
    try {
      const res = await importComplexSheet({
        label: fileName,
        rows: picked.map(({ kind, title, body, date, amount, status, fields }) => ({ kind, title, body, date, amount, status, fields })),
      });
      if ("id" in res) return router.push(`/complex/import/${res.id}${res.skipped ? `?skipped=${res.skipped}` : ""}`);
      setErr(res.error);
    } catch {
      setErr("넣지 못했어요. 잠시 뒤 다시 해 주세요.");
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

  if (sheets.length === 0) {
    return (
      <div className="space-y-3">
        <section className="card space-y-2 p-4 text-[14px]">
          <p className="font-bold">단지 자료를 엑셀 하나로</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>가지고 있는 엑셀을 그대로 고르세요. 시트마다 세대, 장부, 업체처럼 종류를 알아봐요.</li>
            <li>무엇이 어디로 들어가는지 보고, 넣을 것만 골라요.</li>
            <li>잘못 넣어도 한 번에 되돌릴 수 있어요.</li>
          </ol>
          <p className="pt-1 text-[13px] text-mute">넣을 수 있는 것: {SHEET_KINDS.map((k) => k.label).join(", ")}</p>
        </section>
        <section className="card space-y-1 p-4 text-[14px]">
          <p className="font-bold">개인정보는 빼고 넣어요</p>
          <p className="text-mute">비밀번호, 주민번호, 계좌번호와 세대 표의 이름·전화번호는 저장하지 않아요. 파일은 이 기기 안에서만 읽고, 고른 내용은 승인된 단지 회원만 봐요.</p>
        </section>
        <label className="btn-primary w-full cursor-pointer">
          <Upload size={18} strokeWidth={1.9} aria-hidden />엑셀 파일 고르기
          {fileInput}
        </label>
        <a href="/complex-import-template.xlsx" download="마당 단지 자료 양식.xlsx" className="btn-ghost w-full">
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
        <p className="text-[13px] text-mute">시트 {sheets.length}개를 읽었어요. 종류가 다르면 시트마다 바꿀 수 있어요.</p>
        {needsYear && (
          <label className="block">
            <span className="label">표에 연도가 없으면</span>
            <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => thisYear + 1 - i).map((y) => <option key={y} value={y}>{y}년으로</option>)}
            </select>
          </label>
        )}
      </section>

      {sheets.map((s, i) => (
        <SheetCard
          key={i}
          sheet={s}
          rows={bySheet[i]}
          funds={funds}
          open={sheets.length === 1}
          isPicked={isPicked}
          onChange={(next, reset) => change(i, next, reset)}
          onPick={(list, v) => setPicks({ ...picks, ...Object.fromEntries(list.map((r) => [r.key, v])) })}
          editing={editing}
          onEditing={setEditing}
          onEdit={(key, e) => {
            setEdits({ ...edits, [key]: { ...edits[key], ...e } });
            setPicks({ ...picks, [key]: true });
            setEditing(null);
          }}
        />
      ))}

      <div className="sticky bottom-24 z-10 space-y-2 pc:bottom-6">
        {err && <p className="card px-4 py-3 text-[14px] text-warn" role="alert">{err}</p>}
        {picked.length > MAX_SHEET_ROWS && <p className="card px-4 py-3 text-[14px] text-warn">한 번에 {MAX_SHEET_ROWS}개까지 넣을 수 있어요. 시트를 나눠서 넣어 주세요.</p>}
        <button type="button" className="btn-primary w-full" disabled={busy || picked.length === 0 || picked.length > MAX_SHEET_ROWS} onClick={send}>
          {busy ? "넣는 중…" : picked.length ? `${picked.length}개 단지에 넣기` : "넣을 것을 골라 주세요"}
        </button>
      </div>
    </div>
  );
}

function SheetCard({ sheet, rows, funds, open, isPicked, onChange, onPick, editing, onEditing, onEdit }: {
  sheet: Sheet;
  rows: SheetRow[];
  funds: { key: string; name: string }[];
  open: boolean;
  isPicked: (r: SheetRow) => boolean;
  onChange: (next: Partial<Sheet>, reset?: boolean) => void;
  onPick: (rows: SheetRow[], v: boolean) => void;
  editing: string | null;
  onEditing: (key: string | null) => void;
  onEdit: (key: string, e: RowEdit) => void;
}) {
  const { plan, on } = sheet;
  const [all, setAll] = useState(false);
  const usable = rows.filter((r) => !r.problem);
  const n = usable.filter(isPicked).length;
  const problems = rows.length - usable.length;
  const held = usable.filter((r) => r.hold).length;
  const hidden = rows.filter((r) => r.fields.nameHidden).length;
  const dropped = droppedHeaders(plan);
  const meta = SHEET_KINDS.find((k) => k.value === plan.kind)!;
  // 문제 있는 줄을 먼저 보여 줘요
  const sorted = [...rows.filter((r) => r.problem), ...usable];
  const shown = all ? sorted : sorted.slice(0, 50);

  return (
    <details className="card group" open={open || undefined}>
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-moss-600"
          aria-label={`${plan.name} 시트 넣기`}
          checked={on}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onChange({ on: e.target.checked }, false)}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{plan.name}</span>
          <span className="block text-[13px] text-mute">
            {!on ? (plan.recognized ? "넣지 않아요" : "종류를 알아보지 못했어요. 눌러서 골라 주세요") : `${meta.label} ${rows.length}개 중 ${n}개`}
            {on && problems > 0 && <span className="text-warn"> · 확인할 것 {problems}개</span>}
          </span>
        </span>
        <ChevronDown size={18} className="shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
      </summary>

      <div className="space-y-3 border-t border-line p-4">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[12px] text-mute">
            종류
            <select className="input mt-1 !px-3 !py-2 text-[14px]" value={plan.kind} onChange={(e) => onChange({ on: true, plan: changeKind(plan, e.target.value as SheetKind) })}>
              {SHEET_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </label>
          {hasMoney(plan.kind) && (
            <label className="text-[12px] text-mute">
              금액 단위
              <select className="input mt-1 !px-3 !py-2 text-[14px]" value={sheet.unit} onChange={(e) => onChange({ unit: e.target.value as PriceUnit })}>
                {PRICE_UNITS.filter((u) => u.value !== "none").map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
              </select>
            </label>
          )}
          {plan.kind === "ledger" && funds.length > 1 && (
            <label className="text-[12px] text-mute">
              어느 통장
              <select className="input mt-1 !px-3 !py-2 text-[14px]" value={sheet.fundKey} onChange={(e) => onChange({ fundKey: e.target.value })}>
                {funds.map((f) => <option key={f.key} value={f.key}>{f.name}</option>)}
              </select>
            </label>
          )}
        </div>

        <details open={!plan.recognized || (on && rows.length === 0) || undefined}>
          <summary className="cursor-pointer text-[13px] font-semibold text-moss-700">표의 칸이 잘못 들어갔나요?</summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {KIND_FIELDS[plan.kind].map((f) => (
              <label key={f.key} className="text-[12px] text-mute">
                {f.label}
                <select
                  className="input mt-1 !px-3 !py-2 text-[14px]"
                  value={plan.map[f.key] ?? ""}
                  onChange={(e) => onChange({ on: true, plan: { ...plan, map: { ...plan.map, [f.key]: e.target.value === "" ? undefined : Number(e.target.value) } } })}
                >
                  <option value="">없음</option>
                  {plan.headers.map((h, c) => (h ? <option key={c} value={c}>{h}</option> : null))}
                </select>
              </label>
            ))}
          </div>
        </details>

        {on && (
          <div className="space-y-1 text-[13px] text-mute">
            <p>&lsquo;{meta.hint}&rsquo;에 들어가요.</p>
            {dropped.length > 0 && <p>넣지 않는 칸: {dropped.join(", ")}</p>}
            {hidden > 0 && <p>돈을 보낸 사람 이름으로 보이는 {hidden}개는 &lsquo;입금&rsquo;으로 바꿨어요.</p>}
            {held > 0 && <p>이미 있거나 겹치는 {held}개는 체크를 풀어 뒀어요.</p>}
          </div>
        )}

        {on && rows.length === 0 && <p className="text-[14px] text-mute">넣을 줄을 찾지 못했어요. 위에서 종류나 칸을 골라 주세요.</p>}
      </div>

      {on && rows.length > 0 && (
        <>
          <label className="flex cursor-pointer items-center gap-3 border-t border-line px-4 py-3 text-[14px] font-semibold">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-moss-600"
              checked={usable.length > 0 && n === usable.length}
              disabled={usable.length === 0}
              ref={(el) => { if (el) el.indeterminate = n > 0 && n < usable.length; }}
              onChange={(e) => onPick(usable, e.target.checked)}
            />
            모두 고르기
          </label>
          <ul className="divide-y divide-line border-t border-line">
            {shown.map((r) => (
              <li key={r.key} className="px-4 py-3">
                <div className="flex items-start gap-3">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                    <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-moss-600" checked={isPicked(r)} disabled={Boolean(r.problem)} onChange={(e) => onPick([r], e.target.checked)} />
                    <span className={cn("min-w-0 flex-1", !isPicked(r) && "opacity-60")}>
                      <span className="block break-words text-[15px] font-semibold">{r.title || "이름 없음"}</span>
                      <span className="block break-words text-[13px] text-mute">{detail(r)}</span>
                      {r.body && <span className="line-clamp-2 whitespace-pre-wrap break-words text-[13px] text-mute">{r.body}</span>}
                      {r.problem && <span className="text-[13px] font-semibold text-warn">{r.problem}</span>}
                      {!r.problem && r.hold && <span className="text-[13px] font-semibold text-moss-700">{r.hold}</span>}
                    </span>
                  </label>
                  <button type="button" className="-m-2 shrink-0 p-2 text-faint" aria-label={`${r.title || "이 줄"} 고치기`} aria-expanded={editing === r.key} onClick={() => onEditing(editing === r.key ? null : r.key)}>
                    <PencilLine size={17} strokeWidth={1.9} aria-hidden />
                  </button>
                </div>
                {editing === r.key && <EditRow r={r} onSave={(e) => onEdit(r.key, e)} />}
              </li>
            ))}
          </ul>
          {!all && sorted.length > shown.length && (
            <button type="button" className="w-full border-t border-line px-4 py-3 text-[14px] font-semibold text-moss-700" onClick={() => setAll(true)}>나머지 {sorted.length - shown.length}개 더 보기</button>
          )}
        </>
      )}
    </details>
  );
}

const DATE_LABEL: Partial<Record<SheetKind, string>> = { due: "납부한 날", ledger: "날짜", decision: "결정한 날", notice: "공지한 날", todo: "기한" };

function EditRow({ r, onSave }: { r: SheetRow; onSave: (e: RowEdit) => void }) {
  const [title, setTitle] = useState(r.title);
  const [body, setBody] = useState(r.body);
  const [date, setDate] = useState(r.date ?? "");
  const [amount, setAmount] = useState(r.amount == null ? "" : String(r.amount));
  const dateLabel = r.kind === "due" && r.status !== "paid" ? undefined : DATE_LABEL[r.kind];
  const money = ["due", "ledger", "decision"].includes(r.kind);
  return (
    <div className="mt-3 space-y-2 pl-8">
      {/* 세대는 번지·지번을 이어 만든 이름이라 여기서 고치지 않아요 */}
      {r.kind !== "unit" && <input className="input !py-2.5" aria-label={labelOf(SHEET_KINDS, r.kind)} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />}
      {(dateLabel || money) && (
        <div className="grid grid-cols-2 gap-2">
          {dateLabel && <input type="date" className="input !py-2.5" aria-label={dateLabel} value={date} onChange={(e) => setDate(e.target.value)} />}
          {money && <input inputMode="numeric" className="input !py-2.5" aria-label="금액 (원)" placeholder="금액 (원)" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 10))} />}
        </div>
      )}
      <textarea className="input min-h-20 !py-2.5" aria-label="내용" placeholder="내용" value={body} maxLength={6000} onChange={(e) => setBody(e.target.value)} />
      <button
        type="button"
        className="btn-soft w-full !py-2.5"
        disabled={!title.trim()}
        onClick={() => onSave({ title: title.trim(), body: body.trim(), ...(dateLabel ? { date: date || null } : {}), ...(money ? { amount: Number(amount) || null } : {}) })}
      >
        확인
      </button>
    </div>
  );
}
