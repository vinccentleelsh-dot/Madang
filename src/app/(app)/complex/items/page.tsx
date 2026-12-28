import Link from "next/link";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DOC_STATUS, GUIDE_SECTIONS, ITEM_KINDS, type ItemKind, missingInfo, requireMember, telHref } from "@/lib/complex";
import { labelOf } from "@/lib/constants";
import { Badge, Empty, Header, PC_CARD, PC_CARDS } from "@/components/ui";
import { cn, hasText, shortDate, todayKST } from "@/lib/util";
import { Phone, Plus, SearchX } from "lucide-react";
import { SearchField } from "@/components/SearchField";
import { ITEM_KIND_ICON } from "@/components/icons";

export default async function ItemsPage({ searchParams }: { searchParams: Promise<{ kind?: string; q?: string; all?: string }> }) {
  const { complex, officer } = await requireMember();
  const sp = await searchParams;
  const kind = (ITEM_KINDS.some((k) => k.value === sp.kind) ? sp.kind : "wiki") as ItemKind;
  const q = sp.q ?? "";
  const meta = ITEM_KINDS.find((k) => k.value === kind)!;
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.complexItems)
    .where(and(
      eq(schema.complexItems.complexId, complex.id),
      eq(schema.complexItems.kind, kind),
      kind === "todo" && !sp.all ? eq(schema.complexItems.status, "open") : undefined,
    ))
    .orderBy(kind === "todo" ? sql`${schema.complexItems.dueDate} asc nulls last` : desc(schema.complexItems.updatedAt))
    .limit(1000);
  const list = (q ? rows.filter((it) => hasText(q, it.title, it.body, ...Object.values(it.fields))) : rows).slice(0, 300);
  const today = todayKST();

  return (
    <>
      <Header title={meta.label} back="/complex" right={<Link href={`/complex/items/new?kind=${kind}`} className="btn-sm"><Plus size={15} strokeWidth={2.4} aria-hidden />추가</Link>} />
      <div className="flex gap-2 overflow-x-auto px-4 py-2 pc:flex-wrap">
        {ITEM_KINDS.map((k) => (
          <Link key={k.value} href={`/complex/items?kind=${k.value}`} className={k.value === kind ? "chip-on" : "chip"}>{k.label}</Link>
        ))}
      </div>
      <main className="reveal page-wide space-y-3 p-4">
        <p className="text-[13px] text-mute">{meta.hint}</p>
        <form>
          <input type="hidden" name="kind" value={kind} />
          <SearchField defaultValue={q} placeholder={`${meta.label} 검색`} />
        </form>
        {kind === "todo" && <Link href={sp.all ? "/complex/items?kind=todo" : "/complex/items?kind=todo&all=1"} className="text-[13px] text-moss-700 underline">{sp.all ? "남은 것만 보기" : "끝난 것도 보기"}</Link>}
        {list.length === 0 ? (
          q ? (
            <Empty icon={SearchX} title="찾는 내용이 없어요">다른 단어로 찾아보세요.</Empty>
          ) : (
            <Empty icon={ITEM_KIND_ICON[kind]} title="아직 적어 둔 내용이 없어요" action={{ href: `/complex/items/new?kind=${kind}`, label: `${meta.label} 적기` }}>
              {meta.hint}
            </Empty>
          )
        ) : (
          <ul className={PC_CARDS}>
            {list.map((it) => (
              <li key={it.id} className={PC_CARD}>
                <Link href={`/complex/items/${it.id}`} className="block h-full px-4 py-3 transition-colors hover:bg-sand/50 active:bg-sand pc:px-5 pc:py-4">
                  <div className="flex items-center gap-2">
                    <span className={cn("flex-1 font-semibold", it.status === "done" && "text-mute line-through")}>{it.title}</span>
                    {kind === "doc" && it.status && <Badge className={it.status === "missing" ? "bg-amber-100 text-amber-800" : it.status === "outdated" ? "bg-orange-100 text-orange-800" : undefined}>{labelOf(DOC_STATUS, it.status)}</Badge>}
                    {kind === "wiki" && it.fields.section && <Badge>{labelOf(GUIDE_SECTIONS, it.fields.section)}</Badge>}
                    {officer && missingInfo(it) && <Badge className="bg-amber-100 text-amber-800">{missingInfo(it)}</Badge>}
                    {kind === "vendor" && telHref(it.fields.contact) && <span className="inline-flex items-center gap-1 text-[14px] text-moss-700"><Phone size={14} strokeWidth={1.9} aria-hidden />{it.fields.contact}</span>}
                    {kind === "equipment" && <Badge className={it.status === "out" ? "bg-amber-100 text-amber-800" : undefined}>{it.status === "out" ? "사용 중" : "있음"}</Badge>}
                    {kind === "todo" && it.dueDate && <span className={cn("text-[12px]", it.dueDate < today && it.status !== "done" ? "font-bold text-warn" : "text-mute")}>{shortDate(it.dueDate)}</span>}
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-[13px] text-mute">
                    {kind === "equipment" ? it.fields.location || it.body : kind === "vendor" ? [it.fields.work, it.fields.lastJob].filter(Boolean).join(" · ") || it.body : it.body}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
