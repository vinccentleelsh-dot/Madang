import { ITEM_KINDS, type ItemKind, requireMember } from "@/lib/complex";
import { Header } from "@/components/ui";
import { ItemForm } from "../ItemForm";

export default async function NewItemPage({ searchParams }: { searchParams: Promise<{ kind?: string; section?: string }> }) {
  await requireMember();
  const { kind: k, section } = await searchParams;
  const kind = (ITEM_KINDS.some((x) => x.value === k) ? k : "wiki") as ItemKind;
  return (
    <>
      <Header title={`${ITEM_KINDS.find((x) => x.value === kind)!.label} 추가`} back={kind === "todo" ? "/complex/items?kind=todo" : "/complex/guide"} />
      <main className="p-4"><ItemForm kind={kind} defaults={section ? { section } : undefined} /></main>
    </>
  );
}
