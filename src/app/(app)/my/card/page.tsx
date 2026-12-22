import Link from "next/link";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { PRODUCT_CATEGORIES, labelOf } from "@/lib/constants";
import { Header, Notice } from "@/components/ui";
import { HomeCard } from "@/components/HomeCard";
import { SendCard } from "@/components/SendCard";
import { SubmitButton } from "@/components/SubmitButton";
import { MEMO_NOTICE } from "@/lib/kakaoMessage";
import { enabledProviders } from "@/lib/oauth";
import { openCard } from "@/lib/shareCard";
import { cn, shortDate } from "@/lib/util";
import { createCard, revokeCard } from "../actions";

// 엑셀로 한꺼번에 넣은 제품은 수십 개가 될 수 있고 CCTV 등도 섞여 있어, 미리 체크하지 않고 직접 고르게 합니다.
const DEFAULT_CATS = ["heat", "water", "appliance", "exterior", "paint", "light"];

export default async function CardPage({ searchParams }: { searchParams: Promise<{ token?: string; kakao?: string }> }) {
  const { home } = await requireHome();
  const { token, kakao } = await searchParams;
  const db = await getDb();
  const products = await db.select().from(schema.products).where(eq(schema.products.homeId, home.id)).orderBy(sql`${schema.products.purchasedAt} desc nulls last`);
  const cards = await db
    .select()
    .from(schema.shareCards)
    .where(and(eq(schema.shareCards.homeId, home.id), gt(schema.shareCards.expiresAt, new Date())))
    .orderBy(desc(schema.shareCards.createdAt));
  const fresh = token ? await openCard(home, token) : null;
  const notice = kakao && Object.hasOwn(MEMO_NOTICE, kakao) ? MEMO_NOTICE[kakao] : null;

  return (
    <>
      <Header title="기사님용 집 정보" back="/my" />
      <main className="reveal space-y-5 p-4">
        {fresh && (
          <section className="space-y-3">
            {notice ? (
              <p role="status" className={cn("rounded-xl px-4 py-3 text-[14px] font-semibold", notice.ok ? "bg-moss-600 text-white" : "bg-sand text-warn")}>{notice.text}</p>
            ) : (
              <p className="rounded-xl bg-moss-600 px-4 py-3 text-[14px] font-semibold text-white">링크를 만들었어요. {shortDate(fresh.card.expiresAt)}까지 열려 있어요.</p>
            )}
            <SendCard
              url={fresh.url}
              message={fresh.message}
              memoHref={enabledProviders().includes("kakao") ? `/auth/kakao?card=${encodeURIComponent(fresh.card.token)}` : null}
              kakaoJsKey={process.env.KAKAO_JS_KEY?.trim() || null}
            />
            <p className="break-all text-center text-[12px] text-mute">{fresh.url}</p>
            <p className="label !mt-4">받는 분이 보는 화면</p>
            <HomeCard home={home} products={fresh.products} showAddress={fresh.card.showAddress} note={fresh.card.note} />
          </section>
        )}

        <form action={createCard} className="card space-y-3 p-4">
          <p className="font-bold">항목 고르기</p>
          <p className="text-[13px] text-mute">보일러 모델, 수전, 외벽 페인트 색처럼 기사님께 필요한 기록만 골라 보내요.</p>
          {products.length === 0 && <p className="text-[14px] text-mute">아직 기록한 제품이 없어요. 제품을 먼저 기록해 주세요.</p>}
          <ul className="max-h-80 space-y-1.5 overflow-y-auto">
            {products.map((p) => (
              <li key={p.id}>
                <label className="flex items-start gap-2 text-[15px]">
                  <input type="checkbox" name="productIds" value={p.id} defaultChecked={!p.importId && DEFAULT_CATS.includes(p.category)} className="mt-1 size-4 accent-moss-600" />
                  <span>
                    {p.name}
                    <span className="block text-[12px] text-mute">{labelOf(PRODUCT_CATEGORIES, p.category)}{p.model && ` · ${p.model}`}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <textarea name="note" rows={2} className="input" placeholder="전할 말 (예: 대문 비번 1234*, 주차는 마당 안쪽)" />
          <label className="flex items-center gap-2 text-[14px]">
            <input type="checkbox" name="showAddress" className="size-4 accent-moss-600" /> 정확한 주소도 보여 주기
          </label>
          <SubmitButton pendingText="만드는 중…">링크 만들기 (7일)</SubmitButton>
        </form>

        {cards.length > 0 && (
          <section className="space-y-2">
            <h3 className="font-bold">열려 있는 링크</h3>
            {cards.map((c) => (
              <div key={c.id} className="card flex items-center gap-2 p-3 text-[14px]">
                <span className="flex-1">항목 {c.productIds.length}개 · {shortDate(c.expiresAt)}까지</span>
                <Link href={`/my/card?token=${c.token}`} className="text-[13px] font-semibold text-moss-700">보내기</Link>
                <form action={revokeCard.bind(null, c.id)}><button className="text-[13px] text-warn">닫기</button></form>
              </div>
            ))}
          </section>
        )}
        <Notice>받는 분은 로그인 없이 볼 수 있고, 링크는 7일 뒤 닫혀요. 비밀번호 같은 민감한 정보는 꼭 필요할 때만 적어 주세요.</Notice>
      </main>
    </>
  );
}
