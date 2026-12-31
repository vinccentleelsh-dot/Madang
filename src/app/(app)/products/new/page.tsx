import { Header } from "@/components/ui";
import { requireHome } from "@/lib/auth";
import { Composer } from "./Composer";

export default async function NewProductPage({ searchParams }: { searchParams: Promise<Partial<Record<"mode" | "place" | "title" | "text" | "url" | "price" | "img" | "brand", string>>> }) {
  await requireHome();
  const { mode, place, ...from } = await searchParams;
  // 다른 앱에서 '공유 → 마당'으로 왔거나, PC 즐겨찾기 단추로 왔을 때
  const text = [from.title, from.text, from.url].filter((s) => typeof s === "string" && s.trim()).join("\n").slice(0, 2000);
  const price = Number(String(from.price ?? "").replace(/[^\d.]/g, "")) || null;
  const seen = from.price || from.img ? { price: price && Math.round(price), imageUrl: /^https?:\/\/\S+$/.test(from.img ?? "") ? from.img!.slice(0, 1000) : null, brand: from.brand?.slice(0, 60) || null } : undefined;
  return (
    <>
      <Header title="제품·자재 기록하기" back="/products" />
      <main className="p-4">
        <Composer initialMode={mode === "barcode" || mode === "quick" ? mode : "link"} place={place?.slice(0, 60)} shared={text ? { text, seen } : undefined} />
      </main>
    </>
  );
}
