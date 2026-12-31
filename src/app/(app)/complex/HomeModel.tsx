import Link from "next/link";
import { loadModel } from "@/lib/complexModelStore";
import { errorText } from "@/lib/errorText";
import { HomeStage } from "@/components/model3d/HomeStage";

/** 단지 첫 화면의 3D 모형. 여기서 오류가 나도 나머지 화면은 그대로 보여요 */
export async function HomeModel({ complexId, mine, officer }: { complexId: string; mine: string | null; officer: boolean }) {
  const m = await loadModel(complexId).catch((e) => {
    console.error("[complex] 첫 화면 모형 오류", errorText(e));
    return null;
  });
  if (!m) return <p className="rounded-2xl bg-sand p-4 text-[14px] text-mute">모형을 불러오지 못했어요. &lsquo;크게 보기&rsquo;로 다시 열어 보세요.</p>;
  return (
    <>
      <HomeStage map={m.map} units={m.units} mine={mine} model={m.model} />
      {officer && !m.saved && (
        <p className="mt-1 text-[14px] text-mute">
          지금 집은 땅 크기에 맞춰 저절로 세운 모양이에요. <Link href="/complex/model" className="font-semibold text-ink underline underline-offset-2">모형 파일(.json) 올리기</Link>
        </p>
      )}
    </>
  );
}
