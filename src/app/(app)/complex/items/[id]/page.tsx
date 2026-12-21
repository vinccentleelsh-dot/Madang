import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DOC_STATUS, GUIDE_SECTIONS, ITEM_FIELDS, ITEM_KINDS, type ItemKind, missingInfo, requireMember, telHref } from "@/lib/complex";
import { labelOf } from "@/lib/constants";
import { Badge, Header } from "@/components/ui";
import { cn, imgSrc, shortDate, todayKST } from "@/lib/util";
import { deleteItem, itemQuick } from "../../actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Phone } from "lucide-react";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { complex, officer } = await requireMember();
  const { id } = await params;
  const db = await getDb();
  const [it] = await db.select().from(schema.complexItems).where(and(eq(schema.complexItems.id, id), eq(schema.complexItems.complexId, complex.id))).limit(1);
  if (!it) notFound();
  const kind = it.kind as ItemKind;
  const meta = ITEM_KINDS.find((k) => k.value === kind)!;
  const fields = ITEM_FIELDS[kind].filter((f) => it.fields[f.key] && !(kind === "vendor" && f.key === "contact" && telHref(it.fields.contact)));
  const tel = kind === "vendor" ? telHref(it.fields.contact) : null;
  const need = officer ? missingInfo(it) : null;
  const today = todayKST();

  return (
    <>
      <Header title={meta.label} back={kind === "todo" ? "/complex/items?kind=todo" : `/complex/guide#${kind === "vendor" ? "vendors" : kind === "doc" ? "docs" : kind === "wiki" ? (it.fields.section ?? "etc") : "equipment"}`} right={<Link href={`/complex/items/${id}/edit`} className="text-[14px] font-semibold text-moss-700">고치기</Link>} />
      <main className="reveal space-y-4 p-4">
        <div className="flex flex-wrap gap-1.5">
          {kind === "doc" && it.status && <Badge>{labelOf(DOC_STATUS, it.status)}</Badge>}
          {kind === "wiki" && it.fields.section && <Badge>{labelOf(GUIDE_SECTIONS, it.fields.section)}</Badge>}
          {need && <Link href={`/complex/items/${id}/edit`}><Badge className="bg-amber-100 text-amber-800">{need} · 채우기</Badge></Link>}
        </div>
        <h2 className={cn("font-display text-[22px] font-semibold leading-snug", it.status === "done" && "text-mute line-through")}>{it.title}</h2>

        {tel && (
          <a href={tel} className="btn-primary flex w-full items-center justify-center gap-2 !py-4 text-[19px]"><Phone size={20} strokeWidth={2} aria-hidden />전화 걸기 <span className="font-normal">{it.fields.contact}</span></a>
        )}

        {(fields.filter((f) => f.key !== "section").length > 0 || it.dueDate) && (
          <dl className="card space-y-2 p-4 text-[16px]">
            {fields.filter((f) => f.key !== "section").map((f) => (
              <div key={f.key} className="flex gap-3">
                <dt className="w-24 shrink-0 text-mute">{f.label}</dt>
                <dd className={cn(f.key === "warrantyUntil" && it.fields[f.key] < today && "text-mute line-through")}>{f.type === "date" ? shortDate(it.fields[f.key]) : it.fields[f.key]}</dd>
              </div>
            ))}
            {it.dueDate && (
              <div className="flex gap-3"><dt className="w-24 shrink-0 text-mute">기한</dt><dd className={cn(it.dueDate < today && it.status !== "done" && "font-bold text-warn")}>{shortDate(it.dueDate)}{it.dueDate < today && it.status !== "done" && " (지남)"}</dd></div>
            )}
          </dl>
        )}

        {kind === "equipment" && (
          it.status === "out" ? (
            <form action={itemQuick.bind(null, id, "return")}><button className="btn-primary w-full">반납했어요</button></form>
          ) : (
            <form action={itemQuick.bind(null, id, "borrow")}><button className="btn-primary w-full">지금 빌려 써요</button></form>
          )
        )}
        {kind === "todo" && (
          <form action={itemQuick.bind(null, id, it.status === "done" ? "reopen" : "done")}>
            <button className={it.status === "done" ? "btn-ghost w-full" : "btn-primary w-full"}>{it.status === "done" ? "다시 열기" : "끝났어요"}</button>
          </form>
        )}

        {it.body && <p className="whitespace-pre-wrap text-[17px] leading-relaxed">{it.body}</p>}
        {it.imageIds.map((i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={imgSrc(i)!} alt="" className="w-full rounded-2xl" />
        ))}
        <p className="text-[12px] text-mute">마지막 수정 {shortDate(it.updatedAt)}</p>
        {officer && <form action={deleteItem.bind(null, id)} className="text-right"><ConfirmButton message={`'${it.title}'을(를) 지울까요?\n모든 세대에서 사라지고 되돌릴 수 없어요.`}>지우기</ConfirmButton></form>}
      </main>
    </>
  );
}
