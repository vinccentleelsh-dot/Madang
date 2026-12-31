import { Suspense } from "react";
import Link from "next/link";
import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { ROLES, currentOf, getMemberships, isOfficer, openComplex, unitLabel } from "@/lib/complex";
import { isUsable } from "@/lib/complexChoice";
import { labelOf } from "@/lib/constants";
import { Badge, Header, Notice } from "@/components/ui";
import { Art, ArtTile, type ArtName } from "@/components/art";
import { ComplexMap } from "@/components/ComplexMap";
import { CopyButton } from "@/components/CopyButton";
import { MODEL_BOX } from "@/components/model3d/size";
import { cn, daysFromToday, nowKST, shortDate, todayKST, won } from "@/lib/util";
import { ConfirmButton } from "@/components/ConfirmButton";
import { complexesAt } from "@/lib/complexSearch";
import { needsApproval } from "@/lib/operator";
import { leaveComplex } from "./actions";
import { ComplexTabs } from "./ComplexTabs";
import { FindComplex } from "./FindComplex";
import { HomeModel } from "./HomeModel";
import { JoinForm } from "./JoinForms";
import { ChevronRight, Download, Hammer, Hourglass, Megaphone, Pin, Search, Settings, ShieldCheck, Users } from "lucide-react";

import { passThrough, type Trace } from "@/lib/trace";

/**
 * 단지 첫 화면 내용. trace를 넘기면 단계마다 걸린 시간을 잴 수 있습니다 (/api/diag/complex).
 */
export async function ComplexHome(trace: Trace = passThrough) {
  const { user, home } = await trace("requireHome", requireHome());
  let all = await trace("getMemberships", getMemberships(user.id));
  // 승인제를 끄기 전에 신청해 둔 단지는 신청한 분이 들어올 때 엽니다
  const waiting = needsApproval() ? [] : all.filter((x) => x.complex.status === "requested");
  if (waiting.length) {
    for (const x of waiting) await openComplex(x.complex.id);
    all = await getMemberships(user.id);
  }
  const m = await currentOf(all);

  if (!m) {
    // 우리 집 주소로 먼저 찾아 봅니다
    const near = await trace("complexesAt", complexesAt({ address: home.address, sido: home.sido, sigungu: home.sigungu, village: home.village, bcode: "", jibun: "" }));
    return (
      <>
        <Header title="우리 단지" />
        <main className="reveal space-y-4 p-4">
          <Notice>
            단지 공지, 안건 투표, 관리비 장부, 단지 백과를 한곳에 모아요. 단톡방은 그대로 쓰고, 찾아봐야 할 것과 결정한 것은 여기에 남겨요.
            앱은 돈을 보내거나 보관하지 않아요.
          </Notice>
          <FindComplex homeAddress={home.address} atHome={{ list: near.map((c) => ({ ...c, joined: false })), waiting: false, approval: needsApproval() }} />
          <details className="space-y-3">
            <summary className="cursor-pointer px-1 text-[14px] font-semibold text-ink">초대 코드를 받았어요</summary>
            <JoinForm />
          </details>
        </main>
      </>
    );
  }

  const { complex, member } = m;
  if (!isUsable(m)) {
    const requested = complex.status !== "open";
    return (
      <>
        <Header title={complex.name} />
        <main className="reveal space-y-4 p-4">
          <ComplexTabs all={all} current={complex.id} />
          <div className="card space-y-2 p-5 text-center">
            <div className="icon-tile mx-auto size-14"><Hourglass size={26} strokeWidth={1.7} aria-hidden /></div>
            <p className="font-bold">{requested ? "새 단지 신청을 확인하고 있어요" : "가입 승인을 기다리고 있어요"}</p>
            <p className="text-[14px] text-mute">{requested ? "마당 운영자가 확인하면 단지가 열리고, 이웃에게 보낼 초대 코드가 나와요. 열리면 알림으로 알려 드릴게요." : "회장·총무님께 알림을 보냈어요. 승인되면 알림으로 알려 드릴게요."}</p>
          </div>
          <form action={leaveComplex.bind(null, complex.id)} className="text-center"><button className="text-[13px] text-mute underline">{requested ? "신청 취소" : "요청 취소"}</button></form>
        </main>
      </>
    );
  }

  const officer = isOfficer(member);
  const db = await trace("getDb", getDb());
  const today = todayKST();
  const { year } = nowKST();
  const in30 = daysFromToday(30);

  const [unit] = member.unitId ? await trace("unit", db.select().from(schema.complexUnits).where(eq(schema.complexUnits.id, member.unitId)).limit(1)) : [];
  const readIds = db.select({ id: schema.complexNoticeReads.noticeId }).from(schema.complexNoticeReads).where(eq(schema.complexNoticeReads.userId, user.id));
  const mapKey = process.env.VWORLD_KEY ?? null;
  const audience = member.resident ? ["all", "residents"] : ["all"];
  const [newcomer, notices, voting, [{ n: guideCount }], todos, out, warranty, [due], [{ n: pending }], [{ n: unreadCount }], [map], lots] = await Promise.all([
    trace("newcomer", db.select().from(schema.complexNotices).where(and(eq(schema.complexNotices.complexId, complex.id), eq(schema.complexNotices.forNewcomers, true), inArray(schema.complexNotices.audience, audience), notInArray(schema.complexNotices.id, readIds))).orderBy(asc(schema.complexNotices.createdAt))),
    trace("notices", db.select({ n: schema.complexNotices, unread: sql<boolean>`${schema.complexNoticeReads.noticeId} is null` }).from(schema.complexNotices).leftJoin(schema.complexNoticeReads, and(eq(schema.complexNoticeReads.noticeId, schema.complexNotices.id), eq(schema.complexNoticeReads.userId, user.id))).where(and(eq(schema.complexNotices.complexId, complex.id), inArray(schema.complexNotices.audience, audience))).orderBy(desc(schema.complexNotices.pinned), desc(schema.complexNotices.createdAt)).limit(4)),
    trace("voting", db.select({ a: schema.complexAgendas, mine: schema.complexVotes.choice }).from(schema.complexAgendas).leftJoin(schema.complexVotes, and(eq(schema.complexVotes.agendaId, schema.complexAgendas.id), eq(schema.complexVotes.homeId, member.homeId))).where(and(eq(schema.complexAgendas.complexId, complex.id), eq(schema.complexAgendas.stage, "voting")))),
    trace("guideCount", db.select({ n: sql<number>`count(*)::int` }).from(schema.complexItems).where(and(eq(schema.complexItems.complexId, complex.id), inArray(schema.complexItems.kind, ["wiki", "vendor", "equipment", "doc"])))),
    trace("todos", db.select().from(schema.complexItems).where(and(eq(schema.complexItems.complexId, complex.id), eq(schema.complexItems.kind, "todo"), eq(schema.complexItems.status, "open"))).orderBy(sql`${schema.complexItems.dueDate} asc nulls last`).limit(4)),
    trace("out", db.select().from(schema.complexItems).where(and(eq(schema.complexItems.complexId, complex.id), eq(schema.complexItems.kind, "equipment"), eq(schema.complexItems.status, "out")))),
    trace("warranty", db.select().from(schema.complexItems).where(and(eq(schema.complexItems.complexId, complex.id), eq(schema.complexItems.kind, "vendor"))).then((l) => l.filter((v) => v.fields.warrantyUntil >= today && v.fields.warrantyUntil <= in30))),
    trace("due", unit ? db.select().from(schema.complexDues).where(and(eq(schema.complexDues.unitId, unit.id), eq(schema.complexDues.year, year))).limit(1) : Promise.resolve([])),
    trace("pending", db.select({ n: sql<number>`count(*)::int` }).from(schema.complexMembers).where(and(eq(schema.complexMembers.complexId, complex.id), eq(schema.complexMembers.status, "pending")))),
    trace("unreadCount", db.select({ n: sql<number>`count(*)::int` }).from(schema.complexNotices).where(and(eq(schema.complexNotices.complexId, complex.id), inArray(schema.complexNotices.audience, audience), notInArray(schema.complexNotices.id, readIds)))),
    trace("map", db.select({ data: schema.complexMaps.data }).from(schema.complexMaps).where(eq(schema.complexMaps.complexId, complex.id)).limit(1)),
    trace("lots", db.select({ id: schema.complexUnits.id, lotNo: schema.complexUnits.lotNo, occupied: schema.complexUnits.occupied }).from(schema.complexUnits).where(eq(schema.complexUnits.complexId, complex.id))),
  ]);

  const menu: { href: string; art: ArtName; label: string; badge?: number }[] = [
    { href: "/complex/notices", art: "mega", label: "공지", badge: unreadCount || undefined },
    { href: "/complex/agendas", art: "vote", label: "안건·결정" },
    { href: "/complex/ledger", art: "wallet", label: "관리비 장부" },
    { href: "/complex/guide#vendors", art: "phone", label: "업체 연락처" },
    { href: "/complex/units", art: "map", label: "집 찾기" },
    { href: "/complex/items?kind=todo", art: "pin", label: "할 일" },
  ];

  return (
    <>
      <Header
        title={complex.name}
        right={
          <>
            <Link href="/search" className="grid size-10 place-items-center rounded-full active:bg-sand pc:hidden" aria-label="찾기"><Search size={22} strokeWidth={2} aria-hidden /></Link>
            {officer && <Link href="/complex/settings" className="grid size-10 place-items-center rounded-full hover:bg-sand active:bg-sand" aria-label="단지 설정"><Settings size={22} strokeWidth={2} aria-hidden /></Link>}
          </>
        }
      />
      <main className="reveal page-wide space-y-7 px-4 pb-4 pt-0 pc:grid pc:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] pc:items-start pc:gap-x-14 pc:gap-y-10 pc:space-y-0">
        <div className="space-y-5 pc:col-span-2 pc:space-y-8">
          <p className="-mt-1 mb-3 text-[14px] text-mute pc:mb-4 pc:text-[15px]">
            {unitLabel(unit) || "필지 미지정"} · {member.title ?? labelOf(ROLES, member.role)}
            {!member.resident && " · 미입주 필지"}
          </p>
          <ComplexTabs all={all} current={complex.id} />

          {/* 배치도가 있으면 3D 모형부터 보여 줘요. 모형 자료가 커서 나머지 화면을 먼저 띄우고 이어서 채워요 */}
          {map && (
            <section>
              <SectionHead title="단지 3D 모형" href="/complex/model" link="크게 보기" />
              <Suspense fallback={<div className={cn(MODEL_BOX, "mb-[52px] grid place-items-center rounded-[var(--radius-card)] bg-sand text-[14px] text-mute")} role="status">단지를 세우는 중이에요</div>}>
                <HomeModel complexId={complex.id} mine={member.unitId} officer={officer} />
              </Suspense>
            </section>
          )}

          {officer && pending > 0 && (
            <Link href="/complex/members" className="tap flex items-center justify-between rounded-[var(--radius-card)] bg-[#ffebe4] p-4">
              <span className="font-bold">가입 요청 {pending}건이 기다려요</span><ChevronRight size={18} aria-hidden />
            </Link>
          )}

          {newcomer.length > 0 && (
            <section className="flex items-start gap-4 rounded-[var(--radius-card)] bg-[#fff3d1] p-5">
              <Art name="mega" size={44} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-extrabold">새로 오셨나요? 꼭 읽을 공지 {newcomer.length}개</p>
                {newcomer.map((n) => (
                  <Link key={n.id} href={`/complex/notices/${n.id}`} className="block text-[15px] underline underline-offset-2">{n.title}</Link>
                ))}
              </div>
            </section>
          )}

          <nav aria-label="단지 메뉴" className="grid grid-cols-6 gap-x-1">
            {menu.map((x) => (
              <Link key={x.href} href={x.href} className="group relative flex flex-col items-center gap-2 text-center text-[11px] font-bold tracking-[-0.05em] pc:gap-2.5 pc:text-[15px] pc:tracking-[-0.018em]">
                <span className="relative">
                  <ArtTile name={x.art} className="size-[52px] !rounded-[18px] transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-95 pc:size-[76px] pc:!rounded-[24px] [&_img]:size-[32px] pc:[&_img]:size-[42px]" />
                  {x.badge ? <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-point px-1 text-[11px] font-bold leading-5 text-ink ring-2 ring-white" aria-label={`안 읽은 공지 ${x.badge}개`}>{x.badge}</span> : null}
                </span>
                {x.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="space-y-8 pc:space-y-12">
          {/* 배치도: 있으면 바로 보여 주고, 없으면 만들 수 있는 운영진에게 등록을 권합니다 */}
          {map ? (
            <section>
              <SectionHead title="단지 배치도" href="/complex/units" link="집 찾기" />
              <ComplexMap home map={map.data} units={lots} mine={member.unitId} found={null} mapKey={mapKey} />
            </section>
          ) : officer && mapKey ? (
            <section className="space-y-4 rounded-[var(--radius-card)] bg-sand p-5 pc:p-7">
              <div className="flex items-center gap-4">
                <Art name="map" size={64} />
                <span className="flex-1">
                  <span className="font-display block text-[20px] font-extrabold">단지 배치도를 등록하세요</span>
                  <span className="block text-[15px] text-mute">단지 주소를 넣으면 땅 모양과 번지를 불러와요. 등록하면 여기에 바로 보여요.</span>
                </span>
              </div>
              <Link href="/complex/draft" className="btn-primary w-full">주소로 배치도 만들기</Link>
            </section>
          ) : (
            <section className="flex items-center gap-4 rounded-[var(--radius-card)] bg-sand p-5">
              <Art name="map" size={48} />
              <span className="flex-1">
                <span className="block font-bold">아직 단지 배치도가 없어요</span>
                <span className="block text-[14px] text-mute">{officer ? "지도 연결이 준비되면 주소로 만들 수 있어요." : "운영진이 등록하면 여기에 보여요."}</span>
              </span>
            </section>
          )}

          <section>
            <SectionHead title="공지" href="/complex/notices" link="전체 보기" />
            <ul>
              {notices.map(({ n, unread }) => (
                <li key={n.id}>
                  <Link href={`/complex/notices/${n.id}`} className="flex items-center gap-2 py-3 text-[16px]">
                    {unread && <span className="size-2 shrink-0 rounded-full bg-point" role="img" aria-label="안 읽음" />}
                    {n.pinned && <Badge>고정</Badge>}
                    <span className={cn("min-w-0 flex-1 truncate", unread && "font-bold")}>{n.title}</span>
                    <span className="shrink-0 text-[13px] text-mute">{shortDate(n.sourceDate ?? n.createdAt)}</span>
                  </Link>
                </li>
              ))}
              {notices.length === 0 && <li className="rounded-2xl bg-sand p-4 text-[14px] text-mute">아직 공지가 없어요.{officer && " 카톡 대화를 가져오면 지난 공지를 한 번에 옮길 수 있어요."}</li>}
            </ul>
          </section>
        </div>

        {/* PC에서는 오른쪽 칸 */}
        <div className="space-y-8 pc:space-y-10">
          <div className="space-y-3">
            {voting.map(({ a, mine }) => (
              <Link key={a.id} href={`/complex/agendas/${a.id}`} className="tap flex items-center gap-4 rounded-[var(--radius-card)] bg-sand p-4 pc:p-5">
                <Art name="vote" size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{a.title}</span>
                  <span className="block text-[13px] text-mute">{mine ? "투표했어요. 결과를 기다리고 있어요" : "투표 중이에요. 아직 안 하셨어요"}</span>
                </span>
                <span className={mine ? "chip !bg-white" : "chip-on"}>{mine ? "보기" : "투표"}</span>
              </Link>
            ))}

            {unit && (
              <Link href="/complex/ledger#guide" className="tap flex items-center gap-4 rounded-[var(--radius-card)] bg-sand p-4 pc:p-5">
                <Art name="wallet" size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{year}년 우리 필지 관리비</span>
                  <span className="block text-[13px] text-mute">{due?.paidAt ? `${shortDate(due.paidAt)} 납부 확인${due.amount ? ` · ${won(due.amount)}` : ""}` : "아직 납부 확인 전이에요"}</span>
                </span>
                <span className="chip !bg-white">납부 안내</span>
              </Link>
            )}

            <Link href="/complex/guide" className="tap flex items-center gap-4 rounded-[var(--radius-card)] bg-sand p-4 pc:p-5">
              <Art name="book" size={44} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">단지 안내</span>
                <span className="block text-[13px] text-mute">{guideCount > 0 ? "관리비 · 쓰레기 · 관리동 · 공용 장비 · 업체 전화번호" : officer ? "아직 비어 있어요. 눌러서 채우는 법을 보세요" : "운영진이 채우면 여기에서 볼 수 있어요"}</span>
              </span>
              <ChevronRight size={20} className="shrink-0 text-faint" aria-hidden />
            </Link>
          </div>

          {(todos.length > 0 || out.length > 0 || warranty.length > 0) && (
            <section className="space-y-2">
              <h2 className="section-title">챙길 것</h2>
              <ul className="divide-y divide-line text-[15px]">
                {todos.map((t) => (
                  <li key={t.id}>
                    <Link href={`/complex/items/${t.id}`} className="flex items-center gap-2 py-3">
                      <Pin size={15} strokeWidth={1.8} className="shrink-0 text-faint" aria-hidden /><span className="flex-1">{t.title}</span>
                      {t.dueDate && <span className={cn("text-[12px]", t.dueDate < today ? "font-bold text-warn" : "text-mute")}>{t.dueDate < today ? "기한 지남" : `${shortDate(t.dueDate)}까지`}</span>}
                    </Link>
                  </li>
                ))}
                {out.map((e) => (
                  <li key={e.id}><Link href={`/complex/items/${e.id}`} className="flex items-center gap-2 py-3"><Hammer size={15} strokeWidth={1.8} className="shrink-0 text-faint" aria-hidden />{e.title} · {e.fields.borrowedBy} 사용 중</Link></li>
                ))}
                {warranty.map((v) => (
                  <li key={v.id}><Link href={`/complex/items/${v.id}`} className="flex items-center gap-2 py-3"><ShieldCheck size={15} strokeWidth={1.8} className="shrink-0 text-faint" aria-hidden />{v.title} 보증이 {shortDate(v.fields.warrantyUntil)}에 끝나요</Link></li>
                ))}
              </ul>
            </section>
          )}

          {officer && (
            <section className="card space-y-3 p-4">
              <h3 className="font-bold">운영진 메뉴</h3>
              <div className="grid grid-cols-2 gap-2 text-[14px]">
                <Link href="/complex/import" className="btn-soft"><Download size={17} strokeWidth={1.9} aria-hidden />엑셀·대화 가져오기</Link>
                <Link href="/complex/notices/new" className="btn-soft"><Megaphone size={17} strokeWidth={1.9} aria-hidden />공지 쓰기</Link>
                <Link href="/complex/members" className="btn-soft"><Users size={17} strokeWidth={1.9} aria-hidden />회원·역할</Link>
                <Link href="/complex/settings" className="btn-soft"><Settings size={17} strokeWidth={1.9} aria-hidden />단지 설정</Link>
              </div>
              <div className="rounded-2xl bg-sand p-4 text-[14px]">
                초대 코드 <code className="font-mono font-bold">{complex.code}</code>
                <p className="mt-1 text-[12px] text-mute">단톡방에 이 코드와 함께 앱 주소를 알려 주세요. 가입 요청은 운영진이 승인해요.</p>
              </div>
              <CopyButton text={`${complex.name} 단지 앱에 가입해 주세요. 앱에서 '단지' 탭 → 초대 코드 ${complex.code}`} label="초대 안내 문구 복사" />
            </section>
          )}

          <form action={leaveComplex.bind(null, complex.id)} className="text-center">
            <ConfirmButton pendingText="나가는 중…" message={`${complex.name}에서 나갈까요?\n다시 들어오려면 초대 코드로 가입 요청을 하고 승인받아야 해요.${officer ? "\n운영진이 혼자라면 승인해 줄 사람이 없어 다시 들어올 수 없어요." : ""}`}>단지에서 나가기</ConfirmButton>
          </form>
        </div>
      </main>
    </>
  );
}

function SectionHead({ title, href, link }: { title: string; href: string; link: string }) {
  return (
    <div className="mb-2.5 flex items-end justify-between">
      <h2 className="section-title">{title}</h2>
      <Link href={href} className="-mr-1 inline-flex items-center gap-0.5 rounded-full px-1 text-[14px] font-medium text-mute transition-colors hover:text-ink">{link}<ChevronRight size={16} strokeWidth={2} aria-hidden /></Link>
    </div>
  );
}
