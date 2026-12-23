import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { GUIDE_SECTIONS, requireOfficer } from "@/lib/complex";
import { labelOf } from "@/lib/constants";
import { CANDIDATE_KINDS } from "@/lib/kakaoImport";
import { Empty, Header, Notice, RADIO_CHIP } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { shortDate, won } from "@/lib/util";
import { applyImport, deleteImport, undoComplexSheet } from "../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ChevronRight, CircleCheck } from "lucide-react";
import { SHEET_KINDS, type SheetKind } from "@/lib/complexSheet";

// 대체로 맞는 종류는 미리 체크, 잡음이 섞이기 쉬운 종류는 직접 고르게
const DEFAULT_ON = new Set(["decision", "doc", "vendor", "equipment"]);

export default async function ImportReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ kind?: string; skipped?: string }> }) {
  const { complex } = await requireOfficer();
  const { id } = await params;
  const db = await getDb();
  const [imp] = await db.select().from(schema.complexImports).where(and(eq(schema.complexImports.id, id), eq(schema.complexImports.complexId, complex.id))).limit(1);
  if (!imp) notFound();
  if (imp.stats.source === "sheet") return <SheetResult imp={imp} skipped={Number((await searchParams).skipped) || 0} />;
  const counts = Object.fromEntries(CANDIDATE_KINDS.map((k) => [k.value, imp.candidates.filter((c) => c.kind === k.value && c.status === "new").length]));
  const sp = await searchParams;
  const kind = CANDIDATE_KINDS.find((k) => k.value === sp.kind) ?? CANDIDATE_KINDS.find((k) => counts[k.value] > 0) ?? CANDIDATE_KINDS[0];
  const list = imp.candidates.filter((c) => c.kind === kind.value && c.status === "new");
  const added = imp.candidates.filter((c) => c.status === "added").length;
  const left = imp.candidates.filter((c) => c.status === "new").length;
  const guide = imp.stats.source === "guide";

  return (
    <>
      <Header title="후보 확인" back="/complex/import" />
      <div className="flex gap-2 overflow-x-auto pc:flex-wrap border-b border-line px-4 py-2">
        {CANDIDATE_KINDS.map((k) => (
          <Link key={k.value} href={`?kind=${k.value}`} className={k.value === kind.value ? "chip-on" : "chip"}>{k.label} {counts[k.value]}</Link>
        ))}
      </div>
      <main className="reveal space-y-3 p-4">
        <p className="text-[13px] text-mute">{imp.label} · 넣음 {added} · 남은 후보 {left}</p>
        <Notice>체크한 것만 &lsquo;{kind.hint}&rsquo; 들어가요. 체크하지 않은 후보는 건너뜀으로 표시돼요. 제목은 여기서 바로 고칠 수 있어요.</Notice>
        {list.length === 0 ? (
          <Empty icon={CircleCheck} title={`${kind.label} 후보를 모두 확인했어요`}>{left > 0 ? "위에서 다른 종류를 골라 계속하세요." : "모두 끝났어요. 단지 첫 화면에서 확인해 보세요."}</Empty>
        ) : (
          <form action={applyImport.bind(null, id)} className="space-y-2">
            <input type="hidden" name="kind" value={kind.value} />
            {kind.value === "spend" && (
              <div className="card space-y-2 p-3">
                <p className="text-[13px] font-semibold">어느 통장 지출로 넣을까요</p>
                <div className="flex flex-wrap gap-2">
                  {complex.funds.map((f, i) => (
                    <label key={f.key} className={RADIO_CHIP}><input type="radio" name="fundKey" value={f.key} defaultChecked={i === 0} className="sr-only" />{f.name}</label>
                  ))}
                </div>
              </div>
            )}
            {list.map((c) => (
              <div key={c.key} className="card space-y-2 p-3">
                <input type="hidden" name="shown" value={c.key} />
                <label className="flex items-start gap-3">
                  <input type="checkbox" name="pick" value={c.key} defaultChecked={guide || DEFAULT_ON.has(c.kind)} className="mt-3 size-5 shrink-0" />
                  <span className="min-w-0 flex-1 space-y-1">
                    <input name={`title:${c.key}`} defaultValue={c.title} className="input !py-2 font-semibold" />
                    <span className="block text-[12px] text-mute">
                      {guide ? "" : shortDate(c.date)}{c.amount ? ` · ${won(c.amount)}` : ""}{c.due ? ` · 기한 ${shortDate(c.due)}` : ""}{c.masked ? " · 민감정보 가림" : ""}
                      {c.fields?.section && `${labelOf(GUIDE_SECTIONS, c.fields.section)}`}
                      {c.fields?.contact && ` · 전화 ${c.fields.contact}`}
                      {c.fields?.location && ` · 위치 ${c.fields.location}`}
                    </span>
                  </span>
                </label>
                <details className="pl-8">
                  <summary className="cursor-pointer text-[13px] text-moss-700">내용 보기</summary>
                  <p className="mt-1 whitespace-pre-wrap text-[14px] text-mute">{c.body}</p>
                </details>
              </div>
            ))}
            <div className="sticky bottom-20 pt-2 pc:bottom-6">
              <SubmitButton pendingText="넣는 중…">체크한 {kind.label} 넣기 · 나머지 건너뛰기</SubmitButton>
            </div>
          </form>
        )}
        <form action={deleteImport.bind(null, id)} className="pt-4 text-right"><ConfirmButton message={"이 가져오기 기록을 지울까요?\n단지에 이미 넣은 공지·백과는 그대로 남아요."}>이 가져오기 기록 지우기 (넣은 것은 남아요)</ConfirmButton></form>
      </main>
    </>
  );
}

const SHEET_HREF: Record<SheetKind, string> = {
  unit: "/complex/units",
  due: "/complex/ledger",
  ledger: "/complex/ledger",
  vendor: "/complex/guide#vendors",
  equipment: "/complex/guide#equipment",
  doc: "/complex/guide#docs",
  decision: "/complex/agendas?tab=log",
  notice: "/complex/notices",
  wiki: "/complex/guide",
  todo: "/complex/items?kind=todo",
};

/** 엑셀로 넣은 묶음: 무엇이 어디로 갔는지와 되돌리기 */
function SheetResult({ imp, skipped }: { imp: typeof schema.complexImports.$inferSelect; skipped: number }) {
  const groups = SHEET_KINDS.map((k) => ({ ...k, list: imp.candidates.filter((c) => c.kind === k.value) })).filter((g) => g.list.length > 0);
  // 납부와 장부는 연도별로 보여서, 가장 최근 연도로 열어요
  const ledgerYear = imp.candidates.filter((c) => c.kind === "ledger").map((c) => c.date.slice(0, 4)).sort().at(-1);
  return (
    <>
      <Header title="엑셀로 넣은 것" back="/complex/import" />
      <main className="reveal space-y-4 p-4">
        <p className="text-[13px] text-mute">{imp.label} · {shortDate(imp.createdAt)} · 모두 {imp.candidates.length}개</p>
        {skipped > 0 && <Notice>{skipped}개는 이미 납부 기록이 있거나 세대를 찾지 못해 넣지 않았어요.</Notice>}
        <ul className="card divide-y divide-line">
          {groups.map((g) => (
            <li key={g.value}>
              <Link href={g.value === "ledger" && ledgerYear ? `/complex/ledger?year=${ledgerYear}` : SHEET_HREF[g.value]} className="flex items-center gap-2 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{g.label} {g.list.length}개</span>
                  <span className="block truncate text-[13px] text-mute">{g.list.slice(0, 5).map((c) => c.title).join(", ")}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
        <form action={undoComplexSheet.bind(null, imp.id)} className="pt-2 text-right">
          <ConfirmButton pendingText="되돌리는 중…" message={`이 엑셀로 넣은 ${imp.candidates.length}개를 모두 뺄까요?\n넣은 뒤에 고친 내용도 함께 사라져요.`}>모두 되돌리기</ConfirmButton>
        </form>
      </main>
    </>
  );
}
