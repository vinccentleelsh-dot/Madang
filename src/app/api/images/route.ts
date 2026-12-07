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
  if (!OK.includes(file.type)) return NextResponse.json({ error: "사진 파일만 올릴 수 있어요" }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "사진이 너무 커요 (3MB까지)" }, { status: 400 });
  const db = await getDb();
  const [row] = await db
    .insert(schema.images)
    .values({ userId: user.id, mime: file.type, data: Buffer.from(await file.arrayBuffer()) })
    .returning({ id: schema.images.id });
  return NextResponse.json({ id: row.id });
}
