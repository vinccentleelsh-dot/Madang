import Link from "next/link";
import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { ROLES, currentOf, getMemberships, isOfficer, openComplex, unitLabel } from "@/lib/complex";
import { isUsable } from "@/lib/complexChoice";
import { labelOf } from "@/lib/constants";
import { Badge, Header, Notice } from "@/components/ui";
import { ComplexMap } from "@/components/ComplexMap";
import { CopyButton } from "@/components/CopyButton";
import { cn, daysFromToday, nowKST, shortDate, todayKST, won } from "@/lib/util";
import { ConfirmButton } from "@/components/ConfirmButton";
import { complexesAt } from "@/lib/complexSearch";
import { needsApproval } from "@/lib/operator";
import { leaveComplex } from "./actions";
import { ComplexTabs } from "./ComplexTabs";
import { FindComplex } from "./FindComplex";
import { JoinForm } from "./JoinForms";
import { BookOpen, ChevronRight, Download, Hammer, Hourglass, MapPinned, Megaphone, Phone, Pin, Settings, ShieldCheck, Users, Vote, Wallet } from "lucide-react";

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
            <summary className="cursor-pointer px-1 text-[14px] font-semibold text-moss-700">초대 코드를 받았어요</summary>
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
    trace("notices", db.select().from(schema.complexNotices).where(and(eq(schema.complexNotices.complexId, complex.id), inArray(schema.complexNotices.audience, audience))).orderBy(desc(schema.complexNotices.pinned), desc(schema.complexNotices.createdAt)).limit(3)),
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

  const menu = [
    { href: "/complex/notices", icon: Megaphone, label: "공지", badge: unreadCount || undefined },
    { href: "/complex/agendas", icon: Vote, label: "안건·결정" },
    { href: "/complex/ledger", icon: Wallet, label: "관리비 장부" },
    { href: "/complex/guide#vendors", icon: Phone, label: "업체 연락처" },
    { href: "/complex/units", icon: MapPinned, label: "세대·주소 찾기" },
    { href: "/complex/items?kind=todo", icon: Pin, label: "할 일·약속" },
  ];

  return (
    <>
      <Header title={complex.name} right={officer ? <Link href="/complex/settings" className="text-[14px] font-semibold text-moss-700">설정</Link> : undefined} />
      <main className="reveal page-wide space-y-5 p-4 pc:grid pc:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] pc:grid-rows-[auto_auto_1fr] pc:gap-x-8 pc:gap-y-5 pc:space-y-0">
        <div className="space-y-5 pc:col-span-2">
          <ComplexTabs all={all} current={complex.id} />
          <p className="text-[13px] text-mute">
            {unitLabel(unit) || "필지 미지정"} · {member.title ?? labelOf(ROLES, member.role)}
            {!member.resident && " · 미입주 필지"}
          </p>

          {officer && pending > 0 && (
            <Link href="/complex/members" className="card tap flex items-center justify-between bg-amber-50 p-4 ring-1 ring-sun/30">
              <span className="font-semibold">가입 요청 {pending}건이 기다려요</span><ChevronRight size={18} className="text-faint" aria-hidden />
            </Link>
          )}

          {newcomer.length > 0 && (
            <section className="card space-y-2 bg-moss-50 p-4 ring-1 ring-moss-200">
              <p className="font-bold">새로 오셨나요? 꼭 읽을 공지 {newcomer.length}개</p>
              {newcomer.map((n) => (
                <Link key={n.id} href={`/complex/notices/${n.id}`} className="block text-[15px] underline">{n.title}</Link>
              ))}
            </section>
          )}

        </div>

        <div className="space-y-5">
          {/* 배치도: 있으면 바로 보여 주고, 없으면 만들 수 있는 운영진에게 등록을 권합니다 */}
          {map ? (
            <section>
              <div className="mb-2 flex items-end justify-between">
                <h3 className="section-title">단지 배치도</h3>
                <Link href="/complex/units" className="text-[13px] font-semibold text-moss-700">세대·주소 찾기 ›</Link>
              </div>
              <ComplexMap home map={map.data} units={lots} mine={member.unitId} found={null} mapKey={mapKey} />
            </section>
          ) : officer && mapKey ? (
            <section className="card space-y-3 p-5">
              <div className="flex items-center gap-4">
                <span className="icon-tile size-14"><MapPinned size={26} strokeWidth={1.7} aria-hidden /></span>
                <span className="flex-1">
                  <span className="font-display block text-[20px] font-semibold">단지 배치도를 등록하세요</span>
                  <span className="block text-[15px] text-mute">단지 주소를 넣으면 땅 모양과 번지를 불러와요. 등록하면 여기에 바로 보여요.</span>
                </span>
              </div>
              <Link href="/complex/draft" className="btn-primary w-full">주소로 배치도 만들기</Link>
            </section>
          ) : (
            <section className="card flex items-center gap-4 p-5">
              <span className="icon-tile size-11"><MapPinned size={21} strokeWidth={1.8} aria-hidden /></span>
              <span className="flex-1">
                <span className="block font-bold">아직 단지 배치도가 없어요</span>
                <span className="block text-[14px] text-mute">{officer ? "지도 연결이 준비되면 주소로 만들 수 있어요." : "운영진이 등록하면 여기에 보여요."}</span>
              </span>
            </section>
          )}

          <Link href="/complex/guide" className="card tap flex items-center gap-4 p-5">
            <span className="icon-tile size-14"><BookOpen size={26} strokeWidth={1.7} aria-hidden /></span>
            <span className="flex-1">
              <span className="font-display block text-[20px] font-semibold">단지 안내</span>
              <span className="block text-[15px] text-mute">{guideCount > 0 ? "관리비 · 쓰레기 · 관리동 · 공용 장비 · 업체 전화번호" : officer ? "아직 비어 있어요. 눌러서 채우는 법을 보세요" : "운영진이 채우면 여기에서 볼 수 있어요"}</span>
            </span>
            <ChevronRight size={20} className="text-faint" aria-hidden />
          </Link>

          {voting.length > 0 && (
            <section className="space-y-2">
              <h3 className="section-title">투표 중</h3>
              {voting.map(({ a, mine }) => (
                <Link key={a.id} href={`/complex/agendas/${a.id}`} className={cn("card tap flex items-center gap-3 p-4", !mine && "ring-1 ring-warn/30")}>
                  <span className="flex-1 font-semibold">{a.title}</span>
                  <span className={cn("text-[13px]", mine ? "text-mute" : "font-bold text-warn")}>{mine ? "투표함" : "아직 안 함"}</span>
                </Link>
              ))}
            </section>
          )}

          <section>
            <div className="mb-2 flex items-end justify-between">
              <h3 className="section-title">공지</h3>
              <Link href="/complex/notices" className="text-[13px] font-semibold text-moss-700">전체 ›</Link>
            </div>
            <ul className="card divide-y divide-line">
              {notices.map((n) => (
                <li key={n.id}>
                  <Link href={`/complex/notices/${n.id}`} className="flex items-center gap-2 px-4 py-3">
                    {n.pinned && <Badge>고정</Badge>}
                    <span className="flex-1 truncate text-[15px]">{n.title}</span>
                    <span className="text-[12px] text-mute">{shortDate(n.sourceDate ?? n.createdAt)}</span>
                  </Link>
                </li>
              ))}
              {notices.length === 0 && <li className="p-4 text-[14px] text-mute">아직 공지가 없어요.{officer && " 카톡 대화를 가져오면 지난 공지를 한 번에 옮길 수 있어요."}</li>}
            </ul>
          </section>

        </div>

        {/* PC에서는 오른쪽 칸 */}
        <div className="space-y-5 pc:col-start-2 pc:row-span-2 pc:row-start-2">
          <nav className="grid grid-cols-3 gap-2">
            {menu.map((x) => (
              <Link key={x.href} href={x.href} className="card tap relative flex flex-col items-center gap-2 px-2 py-4 text-center text-[14px] font-semibold">
                <span className="icon-tile size-11"><x.icon size={22} strokeWidth={1.8} aria-hidden /></span>
                {x.label}
                {x.badge ? <span className="absolute right-2 top-2 grid min-w-5 place-items-center rounded-full bg-warn px-1 text-[11px] font-bold text-white">{x.badge}</span> : null}
              </Link>
            ))}
          </nav>

          {unit && (
            <section className="card flex items-center gap-3 p-4">
              <span className="icon-tile size-10"><Wallet size={20} strokeWidth={1.8} aria-hidden /></span>
              <span className="flex-1">
                <span className="block font-semibold">{year}년 우리 필지 관리비</span>
                <span className="text-[13px] text-mute">{due?.paidAt ? `${shortDate(due.paidAt)} 납부 확인${due.amount ? ` · ${won(due.amount)}` : ""}` : "아직 납부 확인 전이에요"}</span>
              </span>
              <Link href="/complex/ledger#guide" className="text-[13px] font-semibold text-moss-700">납부 안내 ›</Link>
            </section>
          )}

        </div>

        <div className="space-y-5">
          {(todos.length > 0 || out.length > 0 || warranty.length > 0) && (
            <section className="space-y-2">
              <h3 className="section-title">챙길 것</h3>
              <ul className="card divide-y divide-line text-[14px]">
                {todos.map((t) => (
                  <li key={t.id}>
                    <Link href={`/complex/items/${t.id}`} className="flex items-center gap-2 px-4 py-3">
                      <Pin size={15} strokeWidth={1.8} className="shrink-0 text-faint" aria-hidden /><span className="flex-1">{t.title}</span>
                      {t.dueDate && <span className={cn("text-[12px]", t.dueDate < today ? "font-bold text-warn" : "text-mute")}>{t.dueDate < today ? "기한 지남" : `${shortDate(t.dueDate)}까지`}</span>}
                    </Link>
                  </li>
                ))}
                {out.map((e) => (
                  <li key={e.id}><Link href={`/complex/items/${e.id}`} className="flex items-center gap-2 px-4 py-3"><Hammer size={15} strokeWidth={1.8} className="shrink-0 text-faint" aria-hidden />{e.title} · {e.fields.borrowedBy} 사용 중</Link></li>
                ))}
                {warranty.map((v) => (
                  <li key={v.id}><Link href={`/complex/items/${v.id}`} className="flex items-center gap-2 px-4 py-3"><ShieldCheck size={15} strokeWidth={1.8} className="shrink-0 text-faint" aria-hidden />{v.title} 보증이 {shortDate(v.fields.warrantyUntil)}에 끝나요</Link></li>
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
