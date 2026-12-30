import { redirect } from "next/navigation";
import { requireOfficer } from "@/lib/complex";
import { loadModel } from "@/lib/complexModelStore";
import { Header } from "@/components/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { ModelMaker } from "./ModelMaker";
import { resetModel } from "../actions";

export default async function ModelEditPage() {
  const { complex, member } = await requireOfficer();
  const m = await loadModel(complex.id);
  if (!m) redirect("/complex/model");
  return (
    <>
      <Header title="집 모양 고치기" back="/complex/model" />
      <main className="reveal page-wide space-y-8 p-4">
        <ModelMaker map={m.map} units={m.units} mine={member.unitId} first={m.model} mapKey={process.env.VWORLD_KEY ?? null} />
        {m.saved && (
          <form action={resetModel}>
            <ConfirmButton message={"고친 집 모양을 모두 지울까요?\n땅 높이와 집이 처음 상태로 돌아가고 되돌릴 수 없어요."}>처음 모형으로 되돌리기</ConfirmButton>
          </form>
        )}
      </main>
    </>
  );
}
