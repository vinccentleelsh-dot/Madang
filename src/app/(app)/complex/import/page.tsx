import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOfficer } from "@/lib/complex";
import { Header, Notice, PC_COL, PC_SPLIT } from "@/components/ui";
import { cn, shortDate } from "@/lib/util";
import { ImportUploader } from "./ImportUploader";
import { ChevronRight, FileSpreadsheet, MapPinned } from "lucide-react";

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ undone?: string; kept?: string }> }) {
  const { complex } = await requireOfficer();
  const { undone, kept } = await searchParams;
  const db = await getDb();
  const list = await db.select().from(schema.complexImports).where(eq(schema.complexImports.complexId, complex.id)).orderBy(desc(schema.complexImports.createdAt));
  return (
    <>
      <Header title="엑셀·대화 가져오기" back="/complex" />
      <main className={PC_SPLIT}>
        <div className={cn(PC_COL, "space-y-5 not-last:mb-5")}>
        {undone && (
          <Notice>
            엑셀로 넣은 내용을 뺐어요.{Number(kept) > 0 && ` 회원이 연결됐거나 납부 기록이 따로 있는 세대 ${Number(kept)}곳은 남겨 뒀어요.`}
          </Notice>
        )}
        {process.env.VWORLD_KEY && (
          <Link href="/complex/draft" className="card tap flex items-center gap-4 p-5">
            <span className="icon-tile size-12"><MapPinned size={24} strokeWidth={1.7} aria-hidden /></span>
            <span className="flex-1">
              <span className="block font-bold">주소로 배치도 만들기</span>
              <span className="block text-[14px] text-mute">번지, 도로명, 집이 있는 땅을 공공 정보로 채워요</span>
            </span>
            <ChevronRight size={20} className="text-faint" aria-hidden />
          </Link>
        )}
        <Link href="/complex/import/sheet" className="card tap flex items-center gap-4 p-5">
          <span className="icon-tile size-12"><FileSpreadsheet size={24} strokeWidth={1.7} aria-hidden /></span>
          <span className="flex-1">
            <span className="block font-bold">엑셀 표로 한꺼번에 넣기</span>
            <span className="block text-[14px] text-mute">세대, 관리비 납부, 수입·지출, 업체, 장비, 서류, 회의 결과</span>
          </span>
          <ChevronRight size={20} className="text-faint" aria-hidden />
        </Link>
        </div>
        <div className={cn(PC_COL, "space-y-5")}>
        <section className="card space-y-2 p-4 text-[14px]">
          <p className="font-bold">카톡 대화에서 가져오기</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>카카오톡에서 단톡방을 열고 오른쪽 위 메뉴(줄 세 개)를 눌러요.</li>
            <li>오른쪽 아래 설정(톱니바퀴)에서 &lsquo;대화 내용 내보내기&rsquo;를 눌러요.</li>
            <li>&lsquo;텍스트만 보내기&rsquo;를 골라 휴대폰에 저장하거나 나에게 보내요.</li>
            <li>아래 버튼으로 그 .txt 파일을 골라요.</li>
          </ol>
          <p className="text-[12px] text-mute">대화 원문은 이 휴대폰 안에서만 읽고 서버에 올리지 않아요. 가린 후보 중 운영진이 고른 것만 저장돼요.</p>
        </section>
        <ImportUploader />
        {list.length > 0 && (
          <section className="space-y-2">
            <h3 className="section-title">가져온 파일</h3>
            <ul className="card divide-y divide-line">
              {list.map((imp) => {
                const left = imp.candidates.filter((c) => c.status === "new").length;
                const added = imp.candidates.filter((c) => c.status === "added").length;
                return (
                  <li key={imp.id}>
                    <Link href={`/complex/import/${imp.id}`} className="flex items-center gap-2 px-4 py-3">
                      <span className="flex-1">
                        <span className="block font-semibold">{imp.label || "대화방"}</span>
                        <span className="text-[13px] text-mute">{shortDate(imp.createdAt)} · 넣음 {added}{imp.stats.source !== "sheet" && ` · 남은 후보 ${left}`}</span>
                      </span>
                      <span>›</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        </div>
      </main>
    </>
  );
}
