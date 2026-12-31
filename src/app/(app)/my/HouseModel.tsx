"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Art } from "@/components/art";
import type { Vault } from "@/lib/drawingCrypto";
import { dropCopies, readCopy, saveCopy, type HouseCopy } from "@/lib/houseCopy";
import type { GardenPlant } from "@/lib/gardenPlan";
import { isEmpty, type HousePlan } from "@/lib/housePlan";
import { cn } from "@/lib/util";
import { UnlockForm, useVaultKey } from "./drawings/VaultGate";
import { loadPlan } from "./plan/planSync";

const SIZE = "h-[min(48dvh,380px)] pc:h-[clamp(320px,46dvh,480px)]";
const Blank = ({ children }: { children: React.ReactNode }) => <div className={`card grid place-items-center p-5 text-center text-[14px] text-mute ${SIZE}`}>{children}</div>;
const HouseCanvas = dynamic(() => import("./plan/House3D").then((m) => m.HouseCanvas), { ssr: false, loading: () => <Blank>집을 세우는 중…</Blank> });

/** 내 집 화면 맨 위의 3D 모형. 그림은 도면 암호로 잠겨 있어서, '암호 없이 보기'를 켠 기기가 아니면 그 자리에서 암호를 받아요 */
export function HouseModel({ homeId, vault, rev, plants }: { homeId: string; vault: Vault; rev: number; plants: GardenPlant[] }) {
  const key = useVaultKey(homeId);
  /** 이 기기에 남긴 것. 아직 안 봤으면 undefined */
  const [copy, setCopy] = useState<HouseCopy | null>();
  const [fresh, setFresh] = useState<{ plan: HousePlan; rev: number } | "failed" | null>(null);
  const [stay, setStay] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    readCopy(homeId).then((c) => live && setCopy(c));
    return () => {
      live = false;
    };
  }, [homeId]);
  useEffect(() => {
    if (!key) return;
    let live = true;
    loadPlan(key, homeId).then(
      ({ plan, rev }) => {
        if (!live) return;
        setFresh(plan ? { plan, rev } : "failed");
        if (plan) setCopy((c) => c && { homeId, plan, rev });
      },
      () => live && setFresh("failed"),
    );
    return () => {
      live = false;
    };
  }, [key, homeId, round]);

  async function keep(on: boolean, from = fresh) {
    setStay(on);
    if (!on) {
      setCopy(null);
      await dropCopies();
    } else if (from && from !== "failed") {
      const c = { homeId, plan: from.plan, rev: from.rev };
      if (await saveCopy(c)) setCopy(c);
      else {
        setStay(false);
        window.alert("이 브라우저는 저장을 막아 두어서 암호 없이 볼 수 없어요.");
      }
    }
  }
  // 암호를 넣기 전에 켜 두었으면 그림을 받는 대로 남겨요
  const wanted = useRef(keep);
  useEffect(() => {
    wanted.current = keep;
  });
  const due = stay && !copy && !!fresh && fresh !== "failed";
  useEffect(() => {
    if (due) void wanted.current(true);
  }, [due]);

  const opened = key && fresh && fresh !== "failed" ? fresh : null;
  const shown = opened ?? copy;
  const old = !opened && !!copy && copy.rev !== rev;
  const box = (
    <label className="flex items-start gap-2 text-[13px] text-mute">
      <input type="checkbox" checked={stay || !!copy} onChange={(e) => void keep(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-ink" />
      <span>
        <b className="text-ink">이 기기에서는 암호 없이 보기</b>
        <span className="block">이 기기를 쓰는 다른 사람도 집 모형은 볼 수 있어요. 도면은 계속 암호로 잠겨 있어요.</span>
      </span>
    </label>
  );
  return (
    <section>
      <div className="mb-2 flex items-end justify-between">
        <h3 className="section-title">우리 집 3D 모형</h3>
        <Link href="/my/plan?view=3d" className="text-[13px] font-semibold text-ink">크게 보기 ›</Link>
      </div>
      {shown ? (
        <>
          <Model plan={shown.plan} plants={plants} />
          <div className="mt-3">{box}</div>
        </>
      ) : key && fresh === "failed" ? (
        <Blank>
          <span>
            집 모형을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.
            <button type="button" className="btn-ghost mx-auto mt-3" onClick={() => { setFresh(null); setRound(round + 1); }}>다시 불러오기</button>
          </span>
        </Blank>
      ) : key || copy === undefined ? <Blank>집을 불러오는 중…</Blank> : null}
      {copy !== undefined && !key && (!shown || old) && (
        <div className={cn("card p-5", shown ? "mt-3" : "pc:flex pc:items-start pc:gap-8")}>
          <div className="flex items-center gap-3.5 pc:flex-1">
            <Art name="house" size={48} />
            <p className="flex-1 text-[14px] leading-relaxed">{shown ? "다른 기기에서 집 그림을 고쳤어요. 도면 암호를 넣으면 새 모습으로 바뀌어요." : "도면 암호를 넣으면 우리 집이 여기에 보여요."}</p>
          </div>
          <div className={cn("mt-4 space-y-3", !shown && "pc:mt-0 pc:w-[420px]")}>
            <UnlockForm homeId={homeId} vault={vault} inline />
            {!shown && box}
            <Link href="/my/plan" className="inline-block text-[13px] text-mute underline">암호를 잊었어요</Link>
          </div>
        </div>
      )}
    </section>
  );
}

function Model({ plan, plants }: { plan: HousePlan; plants: GardenPlant[] }) {
  if (isEmpty(plan)) return <Blank><Link href="/my/plan" className="underline">아직 그린 방이 없어요. 방을 그리면 여기에 집이 세워져요.</Link></Blank>;
  return (
    <>
      <HouseCanvas plan={plan} plants={plants} inPage className={SIZE} />
      <div className="mt-2 flex items-start justify-between gap-3 text-[13px]">
        <p className="text-mute">옆으로 밀면 집이 돌아가요.</p>
        <span className="flex shrink-0 gap-3 font-semibold">
          {plants.length > 0 && <Link href="/my/plan?view=garden">정원 옮기기 ›</Link>}
          <Link href="/my/plan">방별 제품 보기 ›</Link>
        </span>
      </div>
    </>
  );
}
