import Link from "next/link";
import { requireMember } from "@/lib/complex";
import { loadModel } from "@/lib/complexModelStore";
import { Empty, Header, Notice } from "@/components/ui";
import { ModelView } from "@/components/model3d/ModelView";

export default async function ModelPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { complex, member, officer } = await requireMember();
  const { saved } = await searchParams;
  const m = await loadModel(complex.id);
  return (
    <>
      <Header title="단지 3D 모형" back="/complex" right={m && officer ? <Link href="/complex/model/edit" className="chip">집 모양 고치기</Link> : undefined} />
      {/* reveal의 움직임(transform)이 있으면 '화면 가득 보기'가 화면이 아니라 이 칸에 맞춰져요 */}
      <main className="page-wide space-y-4 p-4">
        {saved && <Notice>모형을 저장했어요. 승인된 이웃 모두에게 이렇게 보여요.</Notice>}
        {m ? (
          <ModelView map={m.map} units={m.units} mine={member.unitId} model={m.model} saved={m.saved} officer={officer} />
        ) : (
          <Empty art="map" title="먼저 배치도가 있어야 해요" action={officer ? { href: "/complex/draft", label: "주소로 배치도 만들기" } : undefined}>
            {officer ? "배치도를 만들면 땅 모양대로 3D 모형이 바로 생겨요." : "운영진이 배치도를 등록하면 3D 모형도 볼 수 있어요."}
          </Empty>
        )}
      </main>
    </>
  );
}
