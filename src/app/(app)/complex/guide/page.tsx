import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DOC_STATUS, GUIDE_SECTIONS, missingInfo, requireMember, telHref } from "@/lib/complex";
import { labelOf } from "@/lib/constants";
import { Badge, Header } from "@/components/ui";
import { cn } from "@/lib/util";
import { BookOpen, ChevronRight, FolderOpen, Hammer, MapPin, Phone, TriangleAlert, Vote } from "lucide-react";
import { GUIDE_SECTION_ICON } from "@/components/icons";

type Item = typeof schema.complexItems.$inferSelect;

/** 주민이 찾아볼 단지 정보를 한 화면에: 큰 글씨, 누르면 바로 전화 */
export default async function GuidePage() {
  const { complex, officer } = await requireMember();
  const db = await getDb();
  const items = await db
    .select()
    .from(schema.complexItems)
    .where(and(eq(schema.complexItems.complexId, complex.id), inArray(schema.complexItems.kind, ["wiki", "vendor", "equipment", "doc"])))
    .orderBy(asc(schema.complexItems.createdAt));

  const by = (k: string) => items.filter((i) => i.kind === k);
  const wiki = by("wiki");
  const sectionOf = (i: Item) => (GUIDE_SECTIONS.some((s) => s.value === i.fields.section) ? i.fields.section : "etc");
  const vendors = by("vendor").sort((a, b) => Number(!telHref(a.fields.contact)) - Number(!telHref(b.fields.contact)));
  const equipment = by("equipment");
  const docs = by("doc");
  const missing = officer ? items.filter((i) => missingInfo(i)) : [];
  const empty = items.length === 0;

  return (
    <>
      <Header title="단지 안내" back="/complex" />
      <nav className="sticky top-14 z-10 flex gap-2 overflow-x-auto bg-paper/85 px-4 py-2.5 backdrop-blur-xl pc:top-[72px] pc:flex-wrap">
        {GUIDE_SECTIONS.filter((s) => s.value !== "etc" || wiki.some((w) => sectionOf(w) === "etc")).map((s) => (
          <a key={s.value} href={`#${s.value}`} className="chip whitespace-nowrap">{s.label}</a>
        ))}
        <a href="#equipment" className="chip whitespace-nowrap">장비</a>
        <a href="#vendors" className="chip whitespace-nowrap">업체</a>
        <a href="#docs" className="chip whitespace-nowrap">서류</a>
      </nav>
      <main className="reveal page-wide space-y-6 p-4 text-[17px] leading-relaxed">
        {empty && (
          <div className="card space-y-2 p-5 text-center">
            <div className="icon-tile mx-auto size-14"><BookOpen size={26} strokeWidth={1.7} aria-hidden /></div>
            <p className="font-bold">아직 단지 안내가 비어 있어요</p>
            {officer ? (
              <p className="text-[15px] text-mute">
                엑셀 표나 카톡 대화를 <Link href="/complex/import" className="font-semibold text-moss-700 underline">가져오기</Link>로 한 번에 넣을 수 있어요.
              </p>
            ) : (
              <p className="text-[15px] text-mute">운영진이 채우면 여기에서 볼 수 있어요.</p>
            )}
          </div>
        )}

        {missing.length > 0 && (
          <section className="card space-y-2 bg-amber-50 p-4 ring-1 ring-sun/30">
            <p className="font-bold">채워야 할 것 {missing.length}개 <span className="text-[13px] font-normal text-mute">(운영진에게만 보여요)</span></p>
            <ul className="space-y-1 text-[15px]">
              {missing.map((i) => (
                <li key={i.id}>
                  <Link href={`/complex/items/${i.id}/edit`} className="flex items-center gap-2 underline">
                    <span className="flex-1">{i.title}</span>
                    <span className="text-[13px] font-semibold text-amber-800">{missingInfo(i)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* PC에서는 두 줄로 나눠요. 갈래 하나가 두 줄에 걸쳐 끊기지는 않아요 */}
        <div className="space-y-6 pc:columns-2 pc:gap-8 pc:*:break-inside-avoid">
        {GUIDE_SECTIONS.map((s) => {
          const list = wiki.filter((w) => sectionOf(w) === s.value);
          if (s.value === "etc" && list.length === 0) return null;
          if (list.length === 0 && !officer && s.value !== "fee") return null;
          return (
            <section key={s.value} id={s.value} className="scroll-mt-28 pc:scroll-mt-44 space-y-2">
              <h2 className="flex items-center gap-2 text-[20px] font-display font-semibold">{(() => { const Icon = GUIDE_SECTION_ICON[s.value]; return <Icon size={20} strokeWidth={1.8} className="text-moss-600" aria-hidden />; })()}{s.label}</h2>
              {s.value === "fee" && complex.feeGuide && <p className="card whitespace-pre-wrap p-4">{complex.feeGuide}</p>}
              {list.map((w) => (
                <article key={w.id} className="card p-4">
                  <div className="flex items-start gap-2">
                    <h3 className="flex-1 font-bold">{w.title}</h3>
                    {officer && <Link href={`/complex/items/${w.id}/edit`} className="shrink-0 text-[13px] text-moss-700">고치기</Link>}
                  </div>
                  {w.body && <Lines text={w.body} />}
                </article>
              ))}
              {s.value === "fee" && (
                <Link href="/complex/ledger#guide" className="card tap flex items-center justify-between p-4 font-semibold text-moss-700">
                  <span>통장 번호·내 납부 확인</span><ChevronRight size={18} aria-hidden />
                </Link>
              )}
              {officer && (
                <Link href={`/complex/items/new?kind=wiki&section=${s.value}`} className="block text-[14px] font-semibold text-moss-700">+ {s.label} 안내 추가</Link>
              )}
            </section>
          );
        })}

        <section id="equipment" className="scroll-mt-28 pc:scroll-mt-44 space-y-2">
          <h2 className="flex items-center gap-2 text-[20px] font-display font-semibold"><Hammer size={20} strokeWidth={1.8} className="text-moss-600" aria-hidden />공용 장비</h2>
          {equipment.length === 0 && <p className="text-[15px] text-mute">아직 등록된 장비가 없어요.</p>}
          {equipment.map((e) => (
            <Link key={e.id} href={`/complex/items/${e.id}`} className="card tap block p-4">
              <div className="flex items-center gap-2">
                <span className="flex-1 font-bold">{e.title}</span>
                {e.status === "out" && <Badge className="bg-amber-100 text-amber-800">사용 중</Badge>}
              </div>
              {e.fields.location ? <p className="flex items-center gap-1.5"><MapPin size={16} strokeWidth={1.8} className="shrink-0 text-faint" aria-hidden />{e.fields.location}</p> : officer && <p className="text-[14px] font-semibold text-amber-800">있는 곳 필요</p>}
              {e.fields.caution && <p className="flex items-start gap-1.5 text-[15px] text-warn"><TriangleAlert size={16} strokeWidth={1.9} className="mt-1 shrink-0" aria-hidden />{e.fields.caution}</p>}
            </Link>
          ))}
          {officer && <Link href="/complex/items/new?kind=equipment" className="block text-[14px] font-semibold text-moss-700">+ 장비 추가</Link>}
        </section>

        <section id="vendors" className="scroll-mt-28 pc:scroll-mt-44 space-y-2">
          <h2 className="flex items-center gap-2 text-[20px] font-display font-semibold"><Phone size={20} strokeWidth={1.8} className="text-moss-600" aria-hidden />업체 연락처</h2>
          {vendors.length === 0 && <p className="text-[15px] text-mute">아직 등록된 업체가 없어요.</p>}
          {vendors.map((v) => {
            const tel = telHref(v.fields.contact);
            return (
              <div key={v.id} className="card flex items-center gap-3 p-4">
                <Link href={`/complex/items/${v.id}`} className="min-w-0 flex-1">
                  <p className="font-bold">{v.title}</p>
                  {v.fields.work && <p className="text-[15px] text-mute">{v.fields.work}</p>}
                  {v.fields.lastJob && <p className="text-[13px] text-mute">{v.fields.lastJob}</p>}
                </Link>
                {tel ? (
                  <a href={tel} className="btn-primary shrink-0 !px-4 !py-3 text-[16px]" aria-label={`${v.title}에 전화`}><Phone size={17} strokeWidth={2} aria-hidden />전화</a>
                ) : (
                  officer && <Link href={`/complex/items/${v.id}/edit`} className="shrink-0 text-[13px] font-semibold text-amber-800 underline">번호 필요</Link>
                )}
              </div>
            );
          })}
          {officer && <Link href="/complex/items/new?kind=vendor" className="block text-[14px] font-semibold text-moss-700">+ 업체 추가</Link>}
        </section>

        <section id="docs" className="scroll-mt-28 pc:scroll-mt-44 space-y-2">
          <h2 className="flex items-center gap-2 text-[20px] font-display font-semibold"><FolderOpen size={20} strokeWidth={1.8} className="text-moss-600" aria-hidden />서류·도면</h2>
          {docs.length === 0 && <p className="text-[15px] text-mute">아직 등록된 서류가 없어요.</p>}
          <ul className="card divide-y divide-line">
            {docs.map((d) => (
              <li key={d.id}>
                <Link href={`/complex/items/${d.id}`} className="flex items-center gap-2 px-4 py-3">
                  <span className="flex-1">
                    <span className="block font-semibold">{d.title}</span>
                    {(d.fields.where || d.body) && <span className="block text-[14px] text-mute">{d.fields.where || d.body.split("\n")[0]}</span>}
                  </span>
                  {d.status && (
                    <Badge className={cn(d.status === "missing" && "bg-amber-100 text-amber-800", d.status === "outdated" && "bg-orange-100 text-orange-800")}>
                      {labelOf(DOC_STATUS, d.status)}
                    </Badge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          {officer && <Link href="/complex/items/new?kind=doc" className="block text-[14px] font-semibold text-moss-700">+ 서류 추가</Link>}
        </section>
        </div>

        <Link href="/complex/agendas?tab=log" className="card tap flex items-center justify-between p-4 font-semibold">
          <span className="flex items-center gap-2"><Vote size={18} strokeWidth={1.8} className="text-moss-600" aria-hidden />지금까지 정한 일과 쓴 돈</span><ChevronRight size={18} className="text-faint" aria-hidden />
        </Link>
      </main>
    </>
  );
}

/** 한 줄에 하나씩 적은 안내를 읽기 쉬운 점 목록으로 */
function Lines({ text }: { text: string }) {
  const lines = text.split("\n").map((l) => l.replace(/^[-•·]\s*/, "").trim()).filter(Boolean);
  if (lines.length === 1) return <p className="mt-1">{lines[0]}</p>;
  return (
    <ul className="mt-1 space-y-1">
      {lines.map((l, i) => (
        <li key={i} className="flex gap-2"><span className="text-moss-600">•</span><span>{l}</span></li>
      ))}
    </ul>
  );
}
