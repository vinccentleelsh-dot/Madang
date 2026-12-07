import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { Header } from "@/components/ui";
import { ProductForm } from "@/components/ProductForm";
import { updateProduct } from "../../actions";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { home } = await requireHome();
  const { id } = await params;
  const db = await getDb();
  const [p] = await db.select().from(schema.products).where(and(eq(schema.products.id, id), eq(schema.products.homeId, home.id))).limit(1);
  if (!p) notFound();
  return (
    <>
      <Header title="기록 고치기" back={`/products/${id}`} />
      <main className="p-4">
        <ProductForm init={p} action={updateProduct.bind(null, id)} />
      </main>
    </>
  );
}
