import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DOC_STATUS, ITEM_FIELDS, ITEM_KINDS, type ItemKind, requireMember } from "@/lib/complex";
import { labelOf } from "@/lib/constants";
import { Badge, Header } from "@/components/ui";
import { cn, imgSrc, shortDate, todayKST } from "@/lib/util";
import { deleteItem, itemQuick } from "../../actions";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { complex, officer } = await requireMember();
  const { id } = await params;
  const db = await getDb();
  const [it] = await db.select().from(schema.complexItems).where(and(eq(schema.complexItems.id, id), eq(schema.complexItems.complexId, complex.id))).limit(1);
  if (!it) notFound();
  const kind = it.kind as ItemKind;
  const meta = ITEM_KINDS.find((k) => k.value === kind)!;
  const fields = ITEM_FIELDS[kind].filter((f) => it.fields[f.key]);
  const today = todayKST();

  return (
    <>
      <Header title={meta.label} back={`/complex/items?kind=${kind}`} right={<Link href={`/complex/items/${id}/edit`} className="text-[14px] font-semibold text-moss-700">고치기</Link>} />
      <main className="space-y-4 p-4">
        <div className="flex flex-wrap gap-1.5">
          {kind === "doc" && it.status && <Badge>{labelOf(DOC_STATUS, it.status)}</Badge>}
          {it.source === "import" && <Badge className="bg-sand text-mute">카톡 대화에서 가져옴{it.sourceDate && ` · ${shortDate(it.sourceDate)}`}</Badge>}
        </div>
        <h2 className={cn("text-[22px] font-extrabold leading-snug", it.status === "done" && "text-mute line-through")}>{meta.icon} {it.title}</h2>

        {(fields.length > 0 || it.dueDate) && (
          <dl className="card space-y-2 p-4 text-[16px]">
            {fields.map((f) => (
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
        {officer && <form action={deleteItem.bind(null, id)} className="text-right"><button className="text-[13px] text-mute underline">지우기</button></form>}
      </main>
    </>
  );
}
