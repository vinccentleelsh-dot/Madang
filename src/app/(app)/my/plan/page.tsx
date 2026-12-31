import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { getVault, listDrawings } from "@/lib/drawingStore";
import { Header } from "@/components/ui";
import { PlanApp } from "./PlanApp";

export const metadata = { title: "우리 집 그림" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { home } = await requireHome();
  const db = await getDb();
  const p = schema.products;
  const [vault, drawings, products] = await Promise.all([
    getVault(home.id),
    listDrawings(home.id),
    db.select({ id: p.id, name: p.name, brand: p.brand, model: p.model, place: p.place }).from(p).where(eq(p.homeId, home.id)).orderBy(p.name),
  ]);
  return (
    <>
      <Header title="우리 집 그림" back="/my" />
      <main className="page-wide p-4">
        <PlanApp homeId={home.id} vault={vault} drawings={drawings} products={products} start={(await searchParams).view === "3d" ? "3d" : "view"} />
      </main>
    </>
  );
}
