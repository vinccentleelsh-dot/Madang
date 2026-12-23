import { requireHome } from "@/lib/auth";
import { getVault } from "@/lib/drawingStore";
import { Header } from "@/components/ui";
import { DrawingUploader } from "./DrawingUploader";

export default async function NewDrawingPage() {
  const { home } = await requireHome();
  const vault = await getVault(home.id);
  return (
    <>
      <Header title="도면 올리기" back="/my/drawings" />
      <main className="reveal space-y-5 p-4">
        <DrawingUploader homeId={home.id} vault={vault} />
      </main>
    </>
  );
}
