import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getUser } from "@/lib/auth";
import { imageAccess } from "@/lib/imageAccess";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const missing = () => new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const user = await getUser();
  if (!user) return missing();
  const db = await getDb();
  const [img] = await db.select().from(schema.images).where(eq(schema.images.id, id)).limit(1);
  const access = img && (await imageAccess(user.id, img));
  if (!access) return missing();
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      "X-Content-Type-Options": "nosniff",
      // 단지 자료는 탈퇴·승인 취소가 바로 반영되게 저장하지 않습니다
      "Cache-Control": access === "complex" ? "private, no-store" : "private, max-age=86400",
    },
  });
}
