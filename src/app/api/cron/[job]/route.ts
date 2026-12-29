import { sendEveningWeather, sendMorningTasks } from "@/lib/dailyPush";

// Vercel Cron이 하루 한 번씩 부릅니다 (vercel.json). 무료 요금제는 그 시(時) 안의 아무 때나 불러요.
// 부르는 시각이 아니면 아무 일도 하지 않고, 같은 날 다시 불려도 이미 받은 사람에게는 보내지 않습니다.
// 그래서 CRON_SECRET이 없어도 밖에서 불러 알림을 더 보낼 수는 없습니다. 있으면 그것도 확인합니다.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const JOBS: Record<string, { run: () => Promise<unknown>; from: number; to: number }> = {
  weather: { run: () => sendEveningWeather(), from: 17, to: 21 },
  tasks: { run: () => sendMorningTasks(), from: 7, to: 11 },
};

export async function GET(req: Request, { params }: { params: Promise<{ job: string }> }) {
  const { job } = await params;
  if (!Object.hasOwn(JOBS, job)) return Response.json({ error: "없는 작업이에요" }, { status: 404 });
  const secret = process.env.CRON_SECRET?.trim();
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ error: "권한이 없어요" }, { status: 401 });

  const { run, from, to } = JOBS[job];
  const hour = new Date(Date.now() + 9 * 3600e3).getUTCHours();
  if (hour < from || hour >= to) return Response.json({ skipped: `한국 시간 ${from}시~${to}시에만 보내요` });
  const result = await run();
  console.log("날마다 보내는 알림", job, JSON.stringify(result));
  // 몇 명에게 갔는지는 서버 기록에만 남깁니다
  return Response.json({ ok: true });
}
