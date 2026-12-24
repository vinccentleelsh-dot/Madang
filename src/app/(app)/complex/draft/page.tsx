import Link from "next/link";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireOfficer } from "@/lib/complex";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CopyButton } from "@/components/CopyButton";
import { Empty, Header } from "@/components/ui";
import { MapPinned } from "lucide-react";
import { deleteMap } from "./actions";
import { DraftMaker } from "./DraftMaker";

export default async function DraftPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const { complex, home } = await requireOfficer();
  const isNew = (await searchParams).new === "1";
  const mapKey = process.env.VWORLD_KEY;
  const db = await getDb();
  // 조회를 한꺼번에 보내지 않고 하나씩 기다립니다 (pooler에서 동시 조회가 멈추는 일이 있음)
  const units = await db
    .select({ lotNo: schema.complexUnits.lotNo, jibun: schema.complexUnits.jibun, occupied: schema.complexUnits.occupied })
    .from(schema.complexUnits)
    .where(eq(schema.complexUnits.complexId, complex.id));
  const [map] = await db.select({ id: schema.complexMaps.id }).from(schema.complexMaps).where(eq(schema.complexMaps.complexId, complex.id)).limit(1);

  const intro = isNew && (
    <section className="card space-y-3 p-4">
      <p className="font-bold">{complex.name} 공간을 만들었어요</p>
      <p className="text-[14px]">초대 코드 <code className="font-mono font-bold">{complex.code}</code></p>
      <CopyButton text={`${complex.name} 단지 앱에 가입해 주세요. 앱에서 '단지' 탭 → 초대 코드 ${complex.code}`} label="초대 안내 문구 복사" />
      <p className="text-[13px] text-mute">이제 배치도를 만들어 두면 이웃이 자기 집을 바로 찾을 수 있어요. <Link href="/complex" className="font-semibold text-moss-700 underline">나중에 할게요</Link></p>
    </section>
  );

  return (
    <>
      <Header title="주소로 배치도 만들기" back={isNew ? "/complex" : "/complex/units"} />
      <main className="reveal space-y-4 p-4">
        {mapKey ? (
          <DraftMaker mapKey={mapKey} homeAddress={home.address} units={units} intro={intro} />
        ) : (
          <>
            {intro}
            <Empty icon={MapPinned} title="아직 준비하고 있어요" action={{ href: "/complex/import/sheet", label: "엑셀로 넣기" }}>
              지도 정보를 연결하면 주소만으로 배치도를 만들 수 있어요. 그동안은 엑셀 표로 세대를 넣을 수 있어요.
            </Empty>
          </>
        )}
        {map && (
          <form action={deleteMap} className="text-center">
            <ConfirmButton message={"지금 배치도 그림을 지울까요?\n세대 목록은 그대로 남아요."}>지금 배치도 지우기</ConfirmButton>
          </form>
        )}
      </main>
    </>
  );
}
