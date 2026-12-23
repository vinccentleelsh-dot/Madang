import { NextResponse } from "next/server";
import { getHome, getUser } from "@/lib/auth";
import { startDrawing } from "@/lib/drawingStore";

/** 도면 올리기 시작. 이어서 PUT /api/drawings/[id]?part=n 으로 잠근 조각을, POST /api/drawings/[id] 로 끝을 알려요. */
export async function POST(req: Request) {
  const user = await getUser();
  const home = user && (await getHome(user.id));
  if (!home) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 });
  const body = await req.json().catch(() => null);
  const r = await startDrawing(home.id, Number(body?.size));
  return r.ok ? NextResponse.json({ id: r.id }) : NextResponse.json({ error: r.error }, { status: r.status });
}
