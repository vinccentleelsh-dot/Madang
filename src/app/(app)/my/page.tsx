import Link from "next/link";
import { count, desc, eq, inArray, isNotNull, and, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { HEATING, HOUSE_TYPES, STRUCTURES, TIMELINE_KINDS, labelOf } from "@/lib/constants";
import { Art } from "@/components/art";
import { ForgetHouse } from "@/components/ForgetHouse";
import { GardenSummary } from "@/components/Garden";
import { Badge, Header } from "@/components/ui";
import { cn, shortDate } from "@/lib/util";
import { logout } from "@/app/(auth)/actions";
import { LOGIN_ERRORS, PROVIDER_LABEL, enabledProviders, isProvider } from "@/lib/oauth";
import { linkedProviders } from "@/lib/socialAuth";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { HouseModel } from "./HouseModel";
import { aiEnabled } from "@/lib/ai";
import { canLookup } from "@/lib/buildingRegister";
import { connectOpenFor } from "@/lib/aiOauth";
import { currentOf, getMemberships } from "@/lib/complex";
import { isUsable } from "@/lib/complexChoice";
import { isOperator, needsApproval } from "@/lib/operator";
import { getVault } from "@/lib/drawingStore";
import { planRev, plantsForPlan } from "@/lib/planStore";
import { REGISTER_FIELDS, fieldText } from "@/lib/register";

export default async function MyPage({ searchParams }: { searchParams: Promise<{ error?: string; linked?: string }> }) {
  const { user, home } = await requireHome();
  const sp = await searchParams;
  const available = enabledProviders();
  const linked = await linkedProviders(user.id);
  const complexes = await getMemberships(user.id);
  const here = await currentOf(complexes);
  const db = await getDb();
  const equip = await db
    .select()
    .from(schema.products)
    .where(and(eq(schema.products.homeId, home.id), inArray(schema.products.category, ["heat", "appliance", "water", "exterior", "paint"])))
    .orderBy(sql`${schema.products.purchasedAt} desc nulls last`)
    .limit(6);
  const recent = await db.select().from(schema.timeline).where(eq(schema.timeline.homeId, home.id)).orderBy(desc(schema.timeline.date), desc(schema.timeline.createdAt)).limit(5);
  const [{ n: drawings }] = await db.select({ n: count() }).from(schema.drawings).where(and(eq(schema.drawings.homeId, home.id), isNotNull(schema.drawings.info)));
  // 그려 둔 집이 있을 때만 맨 위에 3D 모형을 보여요
  const rev = await planRev(home.id);
  const [vault, plants] = rev ? await Promise.all([getVault(home.id), plantsForPlan(home.id)]) : [null, []];
  // 비어 있는 칸은 null: 화면에 '적어 두기' 링크로 보여요
  const facts: [string, string | null][] = [
    ["주소", home.address],
    ["집 형태", labelOf(HOUSE_TYPES, home.houseType)],
    ["구조", labelOf(STRUCTURES, home.structure)],
    ["준공연도", home.builtYear ? `${home.builtYear}년` : null],
    ["면적", home.areaM2 ? `${home.areaM2}㎡` : null],
    ["난방", home.heating ? labelOf(HEATING, home.heating) : null],
  ];

  // 위쪽 기본 정보에 이미 있는 연면적은 빼고 보여요
  const building = home.building;
  const register = building ? REGISTER_FIELDS.filter((f) => f.key !== "totalArea" && building[f.key] && building[f.key] !== "0") : [];

  return (
    <>
      <Header title="내 집" right={<Link href="/my/edit" className="text-[14px] font-semibold text-ink">고치기</Link>} />
      <main className="reveal page-wide space-y-5 p-4 pc:space-y-8">
        {vault ? <HouseModel homeId={home.id} vault={vault} rev={rev} plants={plants} /> : <ForgetHouse />}
        <div className="space-y-5 pc:grid pc:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] pc:grid-rows-[auto_1fr] pc:gap-x-8 pc:gap-y-5 pc:space-y-0">
        <div className="space-y-5">
          <section className="card p-4">
            <p className="text-[13px] text-mute">{user.nickname}님의 집</p>
            <h2 className="text-[20px] font-display font-extrabold">{home.name}</h2>
            <dl className="mt-3 space-y-1.5 text-[14px]">
              {facts.map(([k, v]) => (
                <div key={k} className="flex gap-3">
                  <dt className="w-16 shrink-0 text-mute">{k}</dt>
                  <dd>{v ?? <Link href="/my/edit" className="text-mute underline decoration-line underline-offset-2">적어 두기</Link>}</dd>
                </div>
              ))}
            </dl>
            {facts.some(([, v]) => v == null) && (
              <p className="mt-3 rounded-2xl bg-sand px-3.5 py-2.5 text-[12px] text-ink">준공연도·면적·난방을 적어 두면 수리 견적을 받을 때 바로 꺼내 볼 수 있어요.</p>
            )}
            <p className="mt-3 text-[12px] text-mute">정확한 주소는 나만 봐요. 이웃에게는 &lsquo;{home.village}&rsquo;와 거리만 보여요.</p>
          </section>

          {building ? (
            <section>
              <div className="mb-2 flex items-end justify-between">
                <h3 className="section-title">건축물대장</h3>
                <Link href="/my/register" className="text-[13px] font-semibold text-ink">고치기 ›</Link>
              </div>
              <div className="card p-4">
                <dl className="space-y-1.5 text-[14px]">
                  {register.map((f) => (
                    <div key={f.key} className="flex gap-3">
                      <dt className="w-24 shrink-0 text-mute">{f.label}</dt>
                      <dd>{fieldText(f, building[f.key]!)}</dd>
                    </div>
                  ))}
                </dl>
                {building.floors && (
                  <ul className={cn("space-y-1.5 text-[14px]", register.length > 0 && "mt-3 border-t border-line pt-3")}>
                    {building.floors.map((x, i) => (
                      <li key={i} className="flex gap-3">
                        <span className="w-24 shrink-0 text-mute">{[x.building, x.floor].filter(Boolean).join(" ")}</span>
                        <span>{[x.use, x.area && `${x.area}㎡`].filter(Boolean).join(" · ")}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : (
            <Link href={canLookup() ? "/my/register?load=1" : "/my/register"} className="card tap flex items-center gap-3.5 p-5">
              <Art name="folder" size={44} />
              <span className="flex-1">
                <span className="block font-bold">{canLookup() ? "건축물대장 불러오기" : aiEnabled() ? "건축물대장으로 채우기" : "건축물대장 정보 적기"}</span>
                <span className="text-[13px] text-mute">{canLookup() ? "우리 집 주소로 준공일·면적·구조·층수를 채워요" : aiEnabled() ? "사진이나 PDF를 올리면 면적·구조·지붕을 읽어 와요" : "면적·구조·지붕을 적어 두면 견적 받을 때 편해요"}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
            </Link>
          )}

          <Link href="/my/card" className="tap flex items-center gap-3.5 rounded-[var(--radius-card)] bg-[#ffe9e1] p-5">
            <Art name="toolbox" size={48} />
            <span className="flex-1">
              <span className="block font-bold">수리 기사님용 집 정보 카드</span>
              <span className="text-[13px] text-ink/65">보일러 모델 · A/S 연락처 · 페인트 색상을 링크 하나로</span>
            </span>
            <ChevronRight size={18} className="shrink-0 opacity-70" aria-hidden />
          </Link>

          <Link href="/my/drawings" className="card tap flex items-center gap-3.5 p-5">
            <Art name="book" size={44} />
            <span className="flex-1">
              <span className="block font-bold">우리 집 도면</span>
              <span className="text-[13px] text-mute">{drawings ? `${drawings}개 보관 중 · 내 암호로만 열려요` : "평면도, 배관도, 전기 도면을 암호로 잠가 보관해요"}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
          </Link>

          {!vault && (
            <Link href="/my/plan" className="card tap flex items-center gap-3.5 p-5">
              <Art name="house" size={44} />
              <span className="flex-1">
                <span className="block font-bold">우리 집 그림</span>
                <span className="text-[13px] text-mute">도면을 따라 방을 그리면 이 화면에 3D 모형이 보여요</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
            </Link>
          )}
        </div>

        {/* PC에서는 오른쪽 넓은 칸 */}
        <div className="space-y-5 pc:col-start-2 pc:row-span-2 pc:row-start-1 pc:space-y-8">
          <GardenSummary homeId={home.id} />

          <section>
            <div className="mb-2 flex items-end justify-between">
              <h3 className="section-title">설비·마감재</h3>
              <Link href="/products?cat=heat" className="text-[13px] font-semibold text-ink">제품 기록 ›</Link>
            </div>
            {equip.length === 0 ? (
              <Link href="/products/new" className="card block p-4 text-[14px] text-mute">
                보일러, 수전, 외벽 페인트처럼 냉난방·수도·외장으로 기록한 제품이 여기 모여요.
                <span className="mt-1 block font-semibold text-ink">보일러부터 기록하기 ›</span>
              </Link>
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
              <Link href="/my/timeline" className="text-[13px] font-semibold text-ink">전체 · 기록 추가 ›</Link>
            </div>
            <ul className="card divide-y divide-line">
              {recent.map((t) => (
                <li key={t.id} className="flex items-center gap-2 px-4 py-3 text-[14px]">
                  <Badge className={TIMELINE_KINDS[t.kind]?.color}>{TIMELINE_KINDS[t.kind]?.label ?? t.kind}</Badge>
                  <span className="flex-1 truncate">{t.title}</span>
                  <span className="text-[12px] text-mute">{shortDate(t.date)}</span>
                </li>
              ))}
              {recent.length === 0 && <li className="p-4 text-[14px] text-mute">제품을 기록하거나 할 일을 마치면 날짜순으로 여기 쌓여요. 지난 공사나 수리는 &lsquo;기록 추가&rsquo;로 남길 수 있어요.</li>}
            </ul>
          </section>

        </div>

        <div className="space-y-5">
          <Link href="/complex" className="card tap flex items-center gap-3.5 p-5">
            <Art name="map" size={44} />
            <span className="flex-1">
              <span className="block font-bold">{here ? here.complex.name : "우리 단지"}{complexes.length > 1 && ` 외 ${complexes.length - 1}곳`}</span>
              <span className="text-[13px] text-mute">{here ? (isUsable(here) ? "공지 · 안건 · 관리비 장부 · 단지 백과" : "확인을 기다리고 있어요") : "단지에 살면 초대 코드로 들어가거나 주소로 찾아 등록해요"}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
          </Link>

          <Link href="/notifications/settings" className="card tap flex items-center gap-3.5 p-5">
            <Art name="mega" size={44} />
            <span className="flex-1">
              <span className="block font-bold">알림 설정</span>
              <span className="text-[13px] text-mute">한파, 할 일, 단지 소식을 휴대폰이나 PC로 받아요</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
          </Link>

          {connectOpenFor(user.id) && (
            <Link href="/my/ai" className="card tap flex items-center gap-3.5 p-5">
              <Art name="chat" size={44} />
              <span className="flex-1">
                <span className="block font-bold">내 AI 연결</span>
                <span className="text-[13px] text-mute">Claude에게 물어보면 마당 기록을 찾고 새로 남겨요</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
            </Link>
          )}

          {needsApproval() && isOperator(user.id) && (
            <Link href="/operator" className="card tap flex items-center gap-3.5 p-5">
              <span className="icon-tile size-11"><ShieldCheck size={21} strokeWidth={1.8} aria-hidden /></span>
              <span className="flex-1">
                <span className="block font-bold">마당 운영</span>
                <span className="text-[13px] text-mute">새 단지 신청을 확인해요</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
            </Link>
          )}

          {(available.length > 0 || linked.length > 0) && (
            <section>
              <h3 className="section-title mb-2">로그인 방법</h3>
              {sp.error && LOGIN_ERRORS[sp.error] && <p className="mb-2 text-[14px] text-warn">{LOGIN_ERRORS[sp.error]}</p>}
              {sp.linked && isProvider(sp.linked) && (
                <p className="mb-2 text-[14px] text-ink">{PROVIDER_LABEL[sp.linked]} 계정을 연결했어요. 다음부터 버튼 하나로 로그인해요.</p>
              )}
              <ul className="card divide-y divide-line text-[14px]">
                {user.passwordHash && user.email && (
                  <li className="flex items-center gap-2 px-4 py-3">
                    <span className="flex-1">이메일 · {user.email}</span>
                    <span className="text-mute">사용 중</span>
                  </li>
                )}
                {(["kakao", "google"] as const)
                  .filter((p) => linked.includes(p) || available.includes(p))
                  .map((p) => (
                    <li key={p} className="flex items-center gap-2 px-4 py-3">
                      <span className="flex-1">{PROVIDER_LABEL[p]}</span>
                      {linked.includes(p) ? (
                        <span className="text-mute">연결됨</span>
                      ) : (
                        <a href={`/auth/${p}`} className="font-semibold text-ink">연결하기</a>
                      )}
                    </li>
                  ))}
              </ul>
            </section>
          )}

          <form action={logout} className="text-center">
            <button className="text-[13px] text-mute underline">로그아웃</button>
          </form>
          <p className="text-center text-[13px] text-mute">
            <Link href="/terms" className="underline">이용약관</Link>
            {" · "}
            <Link href="/privacy" className="underline">개인정보처리방침</Link>
            {" · "}
            <Link href="/my/delete" className="underline">회원 탈퇴</Link>
          </p>
        </div>
        </div>
      </main>
    </>
  );
}
