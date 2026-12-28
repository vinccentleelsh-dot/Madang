import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireHome } from "@/lib/auth";
import { REVIEW_TAGS, THANKS } from "@/lib/constants";
import { TOOL_ART } from "@/components/art";
import { Header, Notice, PC_COL, PC_SPLIT, Thumb } from "@/components/ui";
import { PhotoPicker } from "@/components/PhotoPicker";
import { SubmitButton } from "@/components/SubmitButton";
import { cn, imgSrc, shortDate } from "@/lib/util";
import { cancelRental, confirmReturn, extendRental, giveBack, handover, report, respondRental, review, sendMessage } from "../../tools/actions";
import { MessageCircle, Star } from "lucide-react";

const STEPS = ["requested", "accepted", "active", "returned", "completed"];
const STEP_LABEL = ["요청", "수락", "건네받음", "반납", "완료"];

export default async function RentalPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireHome();
  const { id } = await params;
  const db = await getDb();
  const [row] = await db
    .select({ r: schema.rentals, tool: schema.tools })
    .from(schema.rentals)
    .innerJoin(schema.tools, eq(schema.tools.id, schema.rentals.toolId))
    .where(eq(schema.rentals.id, id))
    .limit(1);
  if (!row) notFound();
  const { r, tool } = row;
  const isOwner = tool.ownerId === user.id;
  const isBorrower = r.borrowerId === user.id;
  if (!isOwner && !isBorrower) notFound();
  const people = await db.select({ id: schema.users.id, nickname: schema.users.nickname }).from(schema.users).where(eq(schema.users.id, isOwner ? r.borrowerId : tool.ownerId));
  const other = people[0]?.nickname ?? "이웃";
  const msgs = await db.select().from(schema.rentalMessages).where(eq(schema.rentalMessages.rentalId, id)).orderBy(asc(schema.rentalMessages.createdAt));
  const step = STEPS.indexOf(r.status);
  const chatOpen = ["accepted", "active", "returned", "completed"].includes(r.status);
  const fmt = (d: Date | null) => (d ? `${shortDate(d)} ${d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" })}` : "");

  return (
    <>
      <Header title="대여" back="/neighbors/rentals" />
      <main className={chatOpen ? PC_SPLIT : "space-y-4 p-4"}>
        <div className={cn(PC_COL, "space-y-4")}>
        <Link href={`/neighbors/tools/${tool.id}`} className="card flex items-center gap-3 p-3">
          <Thumb src={imgSrc(tool.imageId)} art={TOOL_ART[tool.kind] ?? TOOL_ART.etc} />
          <div>
            <p className="font-bold">{tool.name}</p>
            <p className="text-[13px] text-mute">{isOwner ? `${other}님에게 빌려줌` : `${other}님에게 빌림`} · {shortDate(r.startDate)}~{shortDate(r.endDate)}{r.extended && " (연장)"}</p>
          </div>
        </Link>

        {step >= 0 && (
          <ol className="flex gap-1">
            {STEP_LABEL.map((l, i) => (
              <li key={l} className="flex-1 text-center text-[11px]">
                <div className={cn("mb-1 h-1.5 rounded-full transition-colors duration-500", i <= step ? "bg-ink" : "bg-line")} />
                <span className={i <= step ? "font-semibold text-ink" : "text-mute"}>{l}</span>
              </li>
            ))}
          </ol>
        )}
        {r.message && <p className="card flex items-start gap-2 p-4 text-[14px]"><MessageCircle size={16} strokeWidth={1.8} className="mt-0.5 shrink-0 text-faint" aria-hidden />{r.message}</p>}

        {/* 상태별 행동 */}
        {r.status === "requested" && isOwner && (
          <div className="flex gap-2">
            <form action={respondRental.bind(null, id, false)} className="flex-1"><SubmitButton className="btn-ghost w-full">이번엔 어려워요</SubmitButton></form>
            <form action={respondRental.bind(null, id, true)} className="flex-1"><SubmitButton className="btn-primary w-full">수락하기</SubmitButton></form>
          </div>
        )}
        {r.status === "requested" && isBorrower && (
          <div className="card space-y-2 p-4 text-center">
            <p className="font-bold">요청을 보냈어요</p>
            <p className="text-[14px] text-mute">주인이 수락하면 채팅이 열려요.</p>
            <form action={cancelRental.bind(null, id)}><button className="text-[13px] text-mute underline">요청 취소</button></form>
          </div>
        )}
        {r.status === "accepted" && (
          <div className="card space-y-3 p-4">
            <p className="font-bold">수락됐어요. 채팅에서 시간과 장소를 정하세요.</p>
            {isBorrower ? (
              <form action={handover.bind(null, id)} className="space-y-2">
                <p className="text-[14px] font-semibold">건네받을 때 사진 찍기 (필수)</p>
                <p className="text-[13px] text-mute">사진을 찍으면 대여가 시작돼요. 문제가 생겼을 때 객관적인 기록이 돼요.</p>
                <PhotoPicker name="imageId" max={1} label="빌릴 때 사진" capture required />
                <SubmitButton>대여 시작</SubmitButton>
              </form>
            ) : (
              <p className="text-[14px] text-mute">{other}님이 건네받으며 사진을 찍으면 대여가 시작돼요.</p>
            )}
          </div>
        )}
        {(r.handoverImageId || r.returnImageId) && (
          <div className="grid grid-cols-2 gap-2">
            {r.handoverImageId && (
              <figure className="card overflow-hidden">
                <Thumb src={imgSrc(r.handoverImageId)} className="aspect-square w-full rounded-none" />
                <figcaption className="p-2 text-[12px] text-mute">빌릴 때 · {fmt(r.handoverAt)}</figcaption>
              </figure>
            )}
            {r.returnImageId && (
              <figure className="card overflow-hidden">
                <Thumb src={imgSrc(r.returnImageId)} className="aspect-square w-full rounded-none" />
                <figcaption className="p-2 text-[12px] text-mute">돌려줄 때 · {fmt(r.returnedAt)}</figcaption>
              </figure>
            )}
          </div>
        )}
        {r.status === "active" && (
          <div className="card space-y-3 p-4">
            <p className="font-bold">대여 중이에요. {shortDate(r.endDate)}까지 돌려주세요.</p>
            {isBorrower && (
              <>
                <form action={giveBack.bind(null, id)} className="space-y-2">
                  <PhotoPicker name="imageId" max={1} label="돌려줄 때 사진" capture required />
                  <SubmitButton>돌려줄 때 사진 찍고 반납</SubmitButton>
                </form>
                {!r.extended && (
                  <form action={extendRental.bind(null, id)}><SubmitButton className="btn-ghost w-full">하루 연장 요청</SubmitButton></form>
                )}
              </>
            )}
          </div>
        )}
        {r.status === "returned" && (
          <div className="card space-y-2 p-4">
            <p className="font-bold">반납했어요.</p>
            {isOwner ? (
              <form action={confirmReturn.bind(null, id)}><SubmitButton>받았어요</SubmitButton></form>
            ) : (
              <p className="text-[14px] text-mute">{other}님이 &lsquo;받았어요&rsquo;를 누르면 완료돼요.</p>
            )}
          </div>
        )}
        {r.status === "completed" && isBorrower && !r.reviewTags && (
          <form action={review.bind(null, id)} className="card space-y-3 p-4">
            <p className="font-bold">반납 완료. 한 줄 후기 (눌러서 고르기)</p>
            <div className="flex flex-wrap gap-1.5">
              {REVIEW_TAGS.map((t) => (
                <label key={t} className="chip cursor-pointer has-[:checked]:solid has-[:checked]:text-white">
                  <input type="checkbox" name="tags" value={t} className="hidden" />
                  {t}
                </label>
              ))}
            </div>
            <p className="label !mb-0">감사 표시 (선택)</p>
            <div className="flex flex-wrap gap-1.5">
              {THANKS.map((t) => (
                <label key={t} className="chip has-[:checked]:border-sun has-[:checked]:bg-sun has-[:checked]:text-white">
                  <input type="radio" name="thanks" value={t} className="hidden" />
                  {t}
                </label>
              ))}
            </div>
            <input name="text" className="input" placeholder="더 남길 말 (선택)" />
            <SubmitButton>후기 남기기</SubmitButton>
          </form>
        )}
        {r.status === "completed" && r.reviewTags && (
          <p className="card flex items-start gap-2 p-4 text-[14px]"><Star size={16} strokeWidth={1.8} className="mt-0.5 shrink-0 text-sun" aria-hidden />{r.reviewTags.join(" · ")}{r.thanks && ` · 감사: ${r.thanks}`}</p>
        )}
        {(r.status === "declined" || r.status === "cancelled") && (
          <p className="card p-4 text-center text-mute">{r.status === "declined" ? "이번엔 빌리기 어렵대요." : "취소된 요청이에요."}</p>
        )}

        </div>

        <div className={cn(PC_COL, "space-y-4")}>
        {chatOpen && (
          <section className="space-y-2">
            <h3 className="font-bold">채팅</h3>
            <div className="space-y-1.5">
              {msgs.map((m) => (
                <div key={m.id} className={cn("flex", m.userId === user.id ? "justify-end" : "justify-start")}>
                  <p className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-[15px]", m.userId === user.id ? "bg-ink text-white" : "bg-white border border-line")}>{m.body}</p>
                </div>
              ))}
            </div>
            <form action={sendMessage.bind(null, id)} className="flex gap-2">
              <input name="body" className="input" placeholder={isOwner ? "예: 토요일 10시에 대문 앞에 둘게요" : "메시지"} required />
              <SubmitButton className="btn-primary shrink-0" pendingText="…">보내기</SubmitButton>
            </form>
          </section>
        )}

        {["active", "returned", "completed"].includes(r.status) && !r.reported && (
          <details className="text-[13px]">
            <summary className="cursor-pointer text-mute">문제가 있었어요 (신고)</summary>
            <form action={report.bind(null, id)} className="mt-2 space-y-2">
              <textarea name="body" className="input" rows={2} placeholder="어떤 문제였는지 적어 주세요" />
              <SubmitButton className="btn-ghost w-full">신고하기</SubmitButton>
            </form>
          </details>
        )}
        <Notice>앱은 대여 당사자가 아니에요. 빌린 물건 파손은 개인 보험으로 보상되지 않을 수 있어요.</Notice>
        </div>
      </main>
    </>
  );
}
