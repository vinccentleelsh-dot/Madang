import { NextResponse } from "next/server";
import { getHome, getUser } from "@/lib/auth";
import { drawingStream, finishDrawing, getDrawing, lockedSize, savePart } from "@/lib/drawingStore";
import { LOCK_OVERHEAD, MAX_INFO, PART_SIZE } from "@/lib/drawings";

export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

async function myHome() {
  const user = await getUser();
  return user ? getHome(user.id) : null;
}
const needLogin = () => NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 });

/** 브라우저가 잠근 파일 조각 하나 */
export async function PUT(req: Request, ctx: Ctx) {
  const home = await myHome();
  if (!home) return needLogin();
  if (Number(req.headers.get("content-length") ?? 0) > PART_SIZE + LOCK_OVERHEAD) return NextResponse.json({ error: "조각이 너무 커요" }, { status: 413 });
  const { id } = await ctx.params;
  const n = Number(new URL(req.url).searchParams.get("part") ?? NaN);
  const r = await savePart(home.id, id, n, Buffer.from(await req.arrayBuffer()));
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.status });
}

/** 조각이 모두 왔는지 확인하고, 잠근 이름·메모를 붙여 보관함에 보이게 */
export async function POST(req: Request, ctx: Ctx) {
  const home = await myHome();
  if (!home) return needLogin();
  const body = await req.json().catch(() => null);
  if (typeof body?.info !== "string" || !body.info || body.info.length > MAX_INFO) return NextResponse.json({ error: "도면 정보를 읽지 못했어요" }, { status: 400 });
  const r = await finishDrawing(home.id, (await ctx.params).id, body.info);
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.status });
}

/** 잠긴 도면 파일. 집주인만 받을 수 있고, 받아도 도면 암호가 있어야 열려요. */
export async function GET(_req: Request, ctx: Ctx) {
  const home = await myHome();
  const d = home && (await getDrawing(home.id, (await ctx.params).id));
  if (!d) return new Response("not found", { status: 404 });
  return new Response(drawingStream(d.id, d.size), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(lockedSize(d.size)),
      "Content-Disposition": "attachment",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
