import { unstable_rethrow } from "next/navigation";
import { getUser } from "@/lib/auth";
import { errorText } from "@/lib/errorText";
import { recorder } from "@/lib/trace";
import { ComplexHome } from "@/app/(app)/complex/ComplexHome";

export const dynamic = "force-dynamic";

/**
 * 로그인한 본인 기준으로 단지 첫 화면이 단계마다 얼마나 걸리는지 봅니다 (단계마다 8초 제한).
 * 단계 이름·시간·행 수·오류 코드만 내보내고 내용은 내보내지 않습니다.
 */
export async function GET() {
  if (!(await getUser())) return Response.json({ ok: false, error: "로그인한 뒤 열어 주세요" }, { status: 401 });
  const { steps, trace } = recorder(8_000);
  const started = performance.now();
  let error: string | null = null;
  try {
    await ComplexHome(trace);
  } catch (e) {
    try {
      unstable_rethrow(e);
      error = errorText(e);
    } catch {
      error = "redirect"; // 집 등록 전이거나 로그인 만료
    }
  }
  return Response.json({ ok: !error, totalMs: Math.round(performance.now() - started), error, steps, region: process.env.VERCEL_REGION ?? null });
}
