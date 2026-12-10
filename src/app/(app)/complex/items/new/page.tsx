import { ITEM_KINDS, type ItemKind, requireMember } from "@/lib/complex";
import { Header } from "@/components/ui";
import { ItemForm } from "../ItemForm";

export default async function NewItemPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requireMember();
  const { kind: k } = await searchParams;
  const kind = (ITEM_KINDS.some((x) => x.value === k) ? k : "wiki") as ItemKind;
  return (
    <>
      <Header title={`${ITEM_KINDS.find((x) => x.value === kind)!.label} 추가`} back={`/complex/items?kind=${kind}`} />
      <main className="p-4"><ItemForm kind={kind} /></main>
    </>
  );
}
