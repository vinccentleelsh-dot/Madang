import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getHome, getUser } from "@/lib/auth";
import { deletePlanPart, getPlanPart, isPlanPart, partLimit, savePlanPart } from "@/lib/planStore";

type Ctx = { params: Promise<{ part: string }> };

/** 집주인과 부른 자리. 여기로 오가는 것은 모두 브라우저가 잠근 값이에요. */
async function target(ctx: Ctx) {
  const user = await getUser();
  const home = user && (await getHome(user.id));
  if (!home) return { error: NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 }) };
  const { part } = await ctx.params;
  return isPlanPart(part) ? { homeId: home.id, part } : { error: NextResponse.json({ error: "없는 자리예요" }, { status: 404 }) };
}

export async function GET(_req: Request, ctx: Ctx) {
  const at = await target(ctx);
  if (at.error) return at.error;
  const r = await getPlanPart(at.homeId, at.part);
  if (!r) return new Response(null, { status: 204 });
  return new Response(new Uint8Array(r.data), {
    headers: { "Content-Type": "application/octet-stream", "X-Rev": String(r.rev), "Content-Disposition": "attachment", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

export async function PUT(req: Request, ctx: Ctx) {
  const at = await target(ctx);
  if (at.error) return at.error;
  if (Number(req.headers.get("content-length") ?? 0) > partLimit(at.part)) return NextResponse.json({ error: "너무 커요" }, { status: 413 });
  const rev = Number(new URL(req.url).searchParams.get("rev") ?? 0);
  if (!Number.isInteger(rev) || rev < 0) return NextResponse.json({ error: "번호가 이상해요" }, { status: 400 });
  const r = await savePlanPart(at.homeId, at.part, rev, Buffer.from(await req.arrayBuffer()));
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  if (!rev) revalidatePath("/my");
  return NextResponse.json({ rev: r.rev });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const at = await target(ctx);
  if (at.error) return at.error;
  await deletePlanPart(at.homeId, at.part);
  revalidatePath("/my");
  return NextResponse.json({ ok: true });
}
