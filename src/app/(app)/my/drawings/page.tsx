import Link from "next/link";
import { requireHome } from "@/lib/auth";
import { getVault, listDrawings } from "@/lib/drawingStore";
import { Header } from "@/components/ui";
import { DrawingList } from "./DrawingList";
import { Plus } from "lucide-react";

export default async function DrawingsPage() {
  const { home } = await requireHome();
  const [vault, rows] = await Promise.all([getVault(home.id), listDrawings(home.id)]);
  return (
    <>
      <Header
        title="우리 집 도면"
        back="/my"
        right={rows.length > 0 && <Link href="/my/drawings/new" className="btn-sm"><Plus size={15} strokeWidth={2} aria-hidden />올리기</Link>}
      />
      <main className="reveal page-wide space-y-6 p-4">
        <DrawingList homeId={home.id} vault={vault} rows={rows} />
      </main>
    </>
  );
}
