import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { type ItemKind, requireMember } from "@/lib/complex";
import { Header } from "@/components/ui";
import { ItemForm } from "../../ItemForm";

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { complex } = await requireMember();
  const { id } = await params;
  const db = await getDb();
  const [it] = await db.select().from(schema.complexItems).where(and(eq(schema.complexItems.id, id), eq(schema.complexItems.complexId, complex.id))).limit(1);
  if (!it) notFound();
  return (
    <>
      <Header title="고치기" back={`/complex/items/${id}`} />
      <main className="p-4"><ItemForm kind={it.kind as ItemKind} item={it} /></main>
    </>
  );
}
