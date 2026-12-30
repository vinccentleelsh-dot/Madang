"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, DraftingCompass } from "lucide-react";
import { Badge, Empty, Notice } from "@/components/ui";
import { DRAWING_ICON } from "@/components/icons";
import { unlockInfo, type Vault } from "@/lib/drawingCrypto";
import { DRAWING_KINDS, DRAWING_STAGES, MAX_HOME_DRAWINGS, extOf, sizeLabel, type DrawingInfo, type LockedDrawing } from "@/lib/drawings";
import { labelOf } from "@/lib/constants";
import { shortDate } from "@/lib/util";
import { VaultGate, VaultSettings } from "./VaultGate";

type Row = LockedDrawing & { open: DrawingInfo | null };

export function DrawingList({ homeId, vault, rows }: { homeId: string; vault: Vault | null; rows: LockedDrawing[] }) {
  return (
    <VaultGate homeId={homeId} vault={vault}>
      {(key) => (
        <>
          <Opened cryptoKey={key} rows={rows} />
          {vault && <VaultSettings homeId={homeId} vault={vault} />}
        </>
      )}
    </VaultGate>
  );
}

function Opened({ cryptoKey, rows }: { cryptoKey: CryptoKey; rows: LockedDrawing[] }) {
  const [items, setItems] = useState<Row[] | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all(rows.map(async (r) => ({ ...r, open: await unlockInfo(cryptoKey, r.id, r.info).catch(() => null) }))).then((x) => live && setItems(x));
    return () => {
      live = false;
    };
  }, [cryptoKey, rows]);

  if (rows.length === 0) {
    return (
      <Empty icon={DraftingCompass} title="아직 올린 도면이 없어요" action={{ href: "/my/drawings/new", label: "도면 올리기" }}>
        평면도, 배관도, 전기 도면을 넣어 두면 벽을 뚫거나 누수를 찾을 때 바로 꺼내 볼 수 있어요. 종이 도면은 사진으로 찍어 올려도 돼요.
      </Empty>
    );
  }
  if (!items) return <p className="py-10 text-center text-[14px] text-mute">도면 이름을 불러오는 중…</p>;

  const groups = DRAWING_KINDS.map((k) => ({
    ...k,
    items: items.filter((r) => (r.open?.kind ?? "etc") === k.value).sort((a, b) => (a.open?.title ?? "").localeCompare(b.open?.title ?? "", "ko", { numeric: true })),
  })).filter((g) => g.items.length);
  const used = rows.reduce((a, r) => a + r.size, 0);

  return (
    <>
      {groups.map((g) => {
        const Icon = DRAWING_ICON[g.value];
        return (
          <section key={g.value}>
            <h2 className="section-title mb-2">{g.label}</h2>
            <ul className="card divide-y divide-line">
              {g.items.map((d) => (
                <li key={d.id}>
                  <Link href={`/my/drawings/${d.id}`} className="flex items-center gap-3.5 px-4 py-3.5">
                    <span className="icon-tile size-10"><Icon size={19} strokeWidth={1.8} aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{d.open?.title ?? "열 수 없는 도면"}</span>
                      <span className="text-[13px] text-mute">{[d.open && extOf(d.open.fileName).toUpperCase(), sizeLabel(d.size), `${shortDate(new Date(d.createdAt))} 올림`].filter(Boolean).join(" · ")}</span>
                    </span>
                    {d.open?.stage && <Badge>{labelOf(DRAWING_STAGES, d.open.stage)}</Badge>}
                    <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <Notice>
        파일과 이름, 메모까지 내 암호로 잠겨 있어요. 이웃이나 단지, 기사님용 집 정보 카드에는 나오지 않아요. 지금 {sizeLabel(MAX_HOME_DRAWINGS)} 중 {sizeLabel(used)}를 쓰고 있어요.
      </Notice>
    </>
  );
}
