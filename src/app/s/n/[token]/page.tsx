import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { byToken } from "@/lib/linkToken";
import { shortDate } from "@/lib/util";
import { Megaphone } from "lucide-react";

export const metadata = { robots: { index: false } };

/** 단톡방에 붙인 공지 링크: 로그인 없이 그 공지 하나만 보여 줍니다. */
export default async function SharedNotice({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [row] = await db
    .select({ n: schema.complexNotices, name: schema.complexes.name })
    .from(schema.complexNotices)
    .innerJoin(schema.complexes, eq(schema.complexes.id, schema.complexNotices.complexId))
    .where(byToken(schema.complexNotices.shareTokenHash, schema.complexNotices.shareToken, token))
    .limit(1);
  if (!row) notFound();
  const { n, name } = row;
  return (
    <main className="mx-auto max-w-[480px] space-y-4 p-5 pc:max-w-[720px] pc:py-14">
      <p className="flex items-center gap-1.5 text-[14px] font-semibold text-moss-700"><Megaphone size={16} strokeWidth={1.9} aria-hidden />{name} 공지</p>
      <h1 className="text-[24px] font-display font-semibold leading-snug">{n.title}</h1>
      <p className="text-[14px] text-mute">{shortDate(n.sourceDate ?? n.createdAt)}</p>
      <p className="whitespace-pre-wrap text-[18px] leading-relaxed">{n.body}</p>
      <Link href="/complex" className="btn-soft w-full">단지 앱에서 다른 공지 보기</Link>
    </main>
  );
}
