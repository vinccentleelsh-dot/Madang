import Link from "next/link";
import { desc, eq, inArray, and } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { HEATING, HOUSE_TYPES, STRUCTURES, TIMELINE_KINDS, labelOf } from "@/lib/constants";
import { Badge, Header } from "@/components/ui";
import { shortDate } from "@/lib/util";
import { logout } from "@/app/(auth)/actions";
import { createComplex, leaveComplex } from "./actions";
import { JoinComplex } from "./JoinComplex";

export default async function MyPage() {
  const { user, home } = await requireHome();
  const db = await getDb();
  const equip = await db
    .select()
    .from(schema.products)
    .where(and(eq(schema.products.homeId, home.id), inArray(schema.products.category, ["heat", "appliance", "water", "exterior", "paint"])))
    .orderBy(desc(schema.products.purchasedAt))
    .limit(6);
  const recent = await db.select().from(schema.timeline).where(eq(schema.timeline.homeId, home.id)).orderBy(desc(schema.timeline.date), desc(schema.timeline.createdAt)).limit(5);
  const facts: [string, string][] = [
    ["주소", home.address],
    ["집 형태", labelOf(HOUSE_TYPES, home.houseType)],
    ["구조", labelOf(STRUCTURES, home.structure)],
    ["준공연도", home.builtYear ? `${home.builtYear}년` : "-"],
    ["면적", home.areaM2 ? `${home.areaM2}㎡` : "-"],
    ["난방", home.heating ? labelOf(HEATING, home.heating) : "-"],
  ];

  return (
    <>
      <Header title="내 집" right={<Link href="/my/edit" className="text-[14px] font-semibold text-moss-700">고치기</Link>} />
      <main className="space-y-5 p-4">
        <section className="card p-4">
          <p className="text-[13px] text-mute">{user.nickname}님의 집</p>
          <h2 className="text-[20px] font-extrabold">{home.name}</h2>
          <dl className="mt-3 space-y-1.5 text-[14px]">
            {facts.map(([k, v]) => (
              <div key={k} className="flex gap-3">
                <dt className="w-16 shrink-0 text-mute">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[12px] text-mute">정확한 주소는 나만 봐요. 이웃에게는 &lsquo;{home.village}&rsquo;와 거리만 보여요.</p>
        </section>

        <Link href="/my/card" className="card flex items-center gap-3 bg-moss-600 p-4 text-white">
          <span className="text-2xl">🔧</span>
          <span className="flex-1">
            <span className="block font-bold">수리 기사님용 집 정보 카드</span>
            <span className="text-[13px] opacity-80">보일러 모델 · A/S 연락처 · 페인트 색상을 링크 하나로</span>
          </span>
          <span>›</span>
        </Link>

        <section>
          <div className="mb-2 flex items-end justify-between">
            <h3 className="section-title">설비·마감재</h3>
            <Link href="/products?cat=heat" className="text-[13px] font-semibold text-moss-700">제품 기록 ›</Link>
          </div>
          {equip.length === 0 ? (
            <p className="card p-4 text-[14px] text-mute">보일러, 수전, 외벽 페인트처럼 냉난방·수도·외장 분류로 기록한 제품이 여기 모여요.</p>
          ) : (
            <ul className="card divide-y divide-line">
              {equip.map((e) => (
                <li key={e.id}>
                  <Link href={`/products/${e.id}`} className="flex items-center gap-2 px-4 py-3">
                    <span className="flex-1">
                      <span className="block font-semibold">{e.name}</span>
                      <span className="text-[13px] text-mute">{[e.brand, e.model, e.spec].filter(Boolean).join(" · ") || "-"}</span>
                    </span>
                    <span className="text-[12px] text-mute">{shortDate(e.purchasedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <div className="mb-2 flex items-end justify-between">
            <h3 className="section-title">집 기록 타임라인</h3>
            <Link href="/my/timeline" className="text-[13px] font-semibold text-moss-700">전체 · 기록 추가 ›</Link>
          </div>
          <ul className="card divide-y divide-line">
            {recent.map((t) => (
              <li key={t.id} className="flex items-center gap-2 px-4 py-3 text-[14px]">
                <Badge className={TIMELINE_KINDS[t.kind]?.color}>{TIMELINE_KINDS[t.kind]?.label ?? t.kind}</Badge>
                <span className="flex-1 truncate">{t.title}</span>
                <span className="text-[12px] text-mute">{shortDate(t.date)}</span>
              </li>
            ))}
            {recent.length === 0 && <li className="p-4 text-[14px] text-mute">제품을 기록하거나 할 일을 완료하면 여기에 쌓여요.</li>}
          </ul>
        </section>

        <section className="card space-y-3 p-4">
          <h3 className="font-bold">우리 단지</h3>
          {home.complexCode ? (
            <>
              <p className="text-[14px]">
                <b>{home.complexName}</b> · 초대 코드 <code className="rounded bg-sand px-1.5 py-0.5 font-mono">{home.complexCode}</code>
              </p>
              <p className="text-[13px] text-mute">같은 단지 이웃에게 코드를 알려 주면 &lsquo;우리 단지만&rsquo; 공구 나눔을 쓸 수 있어요.</p>
              <form action={leaveComplex}><button className="text-[13px] text-mute underline">단지에서 나가기</button></form>
            </>
          ) : (
            <>
              <p className="text-[13px] text-mute">10~30세대 타운하우스·전원 단지라면, 단지 안에서만 공구를 나눌 수 있어요.</p>
              <form action={createComplex} className="flex gap-2">
                <input name="complexName" className="input" placeholder="단지 이름 (예: 솔내마을)" required />
                <button className="btn-soft shrink-0">만들기</button>
              </form>
              <JoinComplex />
            </>
          )}
        </section>

        <form action={logout} className="text-center">
          <button className="text-[13px] text-mute underline">로그아웃</button>
        </form>
      </main>
    </>
  );
}
