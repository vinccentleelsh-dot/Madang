import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOfficer } from "@/lib/complex";
import { Header } from "@/components/ui";
import { NoticeForm } from "../../NoticeForm";

export default async function EditNoticePage({ params }: { params: Promise<{ id: string }> }) {
  const { complex } = await requireOfficer();
  const { id } = await params;
  const db = await getDb();
  const [n] = await db.select().from(schema.complexNotices).where(and(eq(schema.complexNotices.id, id), eq(schema.complexNotices.complexId, complex.id))).limit(1);
  if (!n) notFound();
  return (
    <>
      <Header title="공지 고치기" back={`/complex/notices/${id}`} />
      <main className="p-4"><NoticeForm n={n} /></main>
    </>
  );
}
