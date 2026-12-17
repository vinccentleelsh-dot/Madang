import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { getDb, schema } from "@/db";

const MAX = 3 * 1024 * 1024;
const OK = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 });
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "사진이 없어요" }, { status: 400 });
  if (!OK.includes(file.type)) return NextResponse.json({ error: "사진 파일(JPG·PNG 등)만 올릴 수 있어요" }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "사진이 3MB보다 커요. 더 작은 사진을 골라 주세요" }, { status: 400 });
  const db = await getDb();
  const [row] = await db
    .insert(schema.images)
    .values({ userId: user.id, mime: file.type, data: Buffer.from(await file.arrayBuffer()) })
    .returning({ id: schema.images.id });
  return NextResponse.json({ id: row.id });
}
