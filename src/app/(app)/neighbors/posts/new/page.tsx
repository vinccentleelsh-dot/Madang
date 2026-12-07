import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { Header } from "@/components/ui";
import { PostForm } from "./PostForm";

export default async function NewPostPage({ searchParams }: { searchParams: Promise<{ board?: string }> }) {
  const { home } = await requireHome();
  const { board = "" } = await searchParams;
  const db = await getDb();
  const products = await db
    .select({ id: schema.products.id, name: schema.products.name, place: schema.products.place })
    .from(schema.products)
    .where(eq(schema.products.homeId, home.id))
    .orderBy(desc(schema.products.createdAt))
    .limit(20);
  return (
    <>
      <Header title="글쓰기" back="/neighbors" />
      <main className="p-4">
        <PostForm board={board} products={products} />
      </main>
    </>
  );
}
