import { Header } from "@/components/ui";
import { requireHome } from "@/lib/auth";
import { Composer } from "./Composer";

export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ mode?: string; place?: string }> }) {
  await requireHome();
  const { mode, place } = await searchParams;
  return (
    <>
      <Header title="제품·자재 기록하기" back="/products" />
      <main className="p-4">
        <Composer initialMode={mode === "barcode" || mode === "quick" ? mode : "link"} place={place?.slice(0, 60)} />
      </main>
    </>
  );
}
