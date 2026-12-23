import { notFound } from "next/navigation";
import { requireHome } from "@/lib/auth";
import { getDrawing, getVault } from "@/lib/drawingStore";
import { DrawingDetail } from "./DrawingDetail";

export default async function DrawingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { home } = await requireHome();
  const [vault, drawing] = await Promise.all([getVault(home.id), getDrawing(home.id, id)]);
  if (!drawing || !vault) notFound();
  return <DrawingDetail homeId={home.id} vault={vault} drawing={drawing} />;
}
