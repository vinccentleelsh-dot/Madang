import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { Header } from "@/components/ui";
import { errorText } from "@/lib/errorText";
import { TimeoutError, recorder, withTimeout, type Step } from "@/lib/trace";
import { ComplexHome } from "./ComplexHome";

/**
 * 단지 첫 화면. 불러오다 오류가 나거나 15초가 넘으면, 멈춘 채 두지 않고 무엇이 잘못됐는지 보여 줍니다.
 * (실서비스 기록을 볼 수 없어, 사용자가 화면에 나온 문구를 알려 주면 원인을 찾을 수 있게)
 */
export default async function ComplexPage() {
  // 단계마다 시간을 재 두었다가, 멈추면 어느 단계에서 멈췄는지 화면과 서버 기록에 남깁니다 (내용은 안 남김)
  const { steps, trace } = recorder(20_000);
  try {
    return await withTimeout(ComplexHome(trace), 15_000, "단지 화면");
  } catch (e) {
    unstable_rethrow(e); // 로그인·온보딩으로 보내는 redirect는 그대로
    console.error("[complex] 단지 화면 오류", errorText(e), JSON.stringify(steps));
    return <LoadError error={e} steps={steps} />;
  }
}

function LoadError({ error, steps }: { error: unknown; steps: Step[] }) {
  const slow = error instanceof TimeoutError;
  return (
    <>
      <Header title="우리 단지" />
      <main className="reveal space-y-4 p-4">
        <div className="card space-y-3 p-5">
          <p className="font-bold">{slow ? "단지 화면을 불러오는 데 너무 오래 걸려요" : "단지 화면을 불러오지 못했어요"}</p>
          <p className="text-[14px] text-mute">잠시 뒤 다시 시도해 주세요. 계속 이러면 아래 문구를 캡처해서 알려 주세요.</p>
          <pre className="whitespace-pre-wrap break-all rounded-xl bg-black/5 p-3 text-[12px] leading-relaxed">{errorText(error)}
            {"\n"}
            {steps.map((st) => `${st.name} ${st.ms < 0 ? "끝나지 않음" : `${st.ms}ms`}${st.rows != null ? ` ${st.rows}줄` : ""}${st.error ? ` ${st.error}` : ""}`).join("\n")}
          </pre>
          <div className="flex gap-2">
            {/* 다시 서버에 물어보도록 일반 링크로 새로 엽니다 */}
            <a href="/complex" className="btn-primary flex-1">다시 시도</a>
            <Link href="/home" className="btn-ghost flex-1">홈으로</Link>
          </div>
        </div>
      </main>
    </>
  );
}
