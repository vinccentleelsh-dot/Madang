"use client";

import Script from "next/script";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { BasePicker, useBase } from "@/components/BaseTiles";
import { ParcelMap, type MapLot } from "@/components/ParcelMap";
import { Badge, Notice } from "@/components/ui";
import { placeFromPostcode } from "@/lib/complexFind";
import {
  MAX_LOTS,
  boxOf,
  defaultNaming,
  guessComplex,
  labelAt,
  lotName,
  makeDraft,
  matchUnit,
  packMap,
  pad,
  pathOf,
  pnuFromPostcode,
  toMeters,
  type Box,
  type DraftLot,
  type LotKind,
  type Naming,
  type Parcel,
  type Ring,
} from "@/lib/parcels";
import { cn } from "@/lib/util";
import { parcelByPnu, parcelsInBox, vworldMessage } from "@/lib/vworld";
import { checkBuildings, saveDraft } from "./actions";

type Shape = Parcel & { m: Ring[]; box: Box; d: string };
type Place = { start: string; origin: [number, number]; around: number; shapes: Map<string, Shape> };

const KINDS: { value: LotKind; label: string; tone: string; text: string }[] = [
  { value: "home", label: "집", tone: "fill-moss-600 stroke-white", text: "fill-white" },
  { value: "empty", label: "빈 땅", tone: "fill-white stroke-moss-300", text: "fill-mute" },
  { value: "common", label: "길·공용", tone: "fill-line stroke-faint", text: "fill-faint" },
];
const kindOf = (k: LotKind) => KINDS.find((x) => x.value === k)!;
const STEP_M = 150;
const MAX_AROUND_M = 570;

export function DraftMaker({ mapKey, homeAddress, units, intro }: { intro?: React.ReactNode; mapKey: string; homeAddress: string; units: { lotNo: string; jibun: string; occupied: boolean }[] }) {
  const [place, setPlace] = useState<Place | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<DraftLot[] | null>(null);
  const [touched, setTouched] = useState<Set<string>>(new Set()); // 쓰임을 직접 고른 땅
  const [naming, setNaming] = useState<Naming>("jibun");
  const [current, setCurrent] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const address = useRef<ReturnType<typeof placeFromPostcode>>(undefined);
  const base = useBase("map");

  // ── 1. 주소 ──
  function openSearch() {
    setError(null);
    if (!window.daum?.Postcode || !box.current) {
      setError("주소 찾기를 아직 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.");
      return;
    }
    setSearching(true);
    new window.daum.Postcode({
      width: "100%",
      height: "100%",
      oncomplete: (d) => {
        setSearching(false);
        const pnu = pnuFromPostcode(d);
        address.current = placeFromPostcode(d);
        if (!pnu) setError("이 주소의 지번을 알 수 없어요. 지번이 나오는 다른 주소로 찾아 주세요.");
        else start(() => load(pnu));
      },
    }).embed(box.current, { q: homeAddress });
  }

  async function load(pnu: string) {
    try {
      const home = await parcelByPnu(mapKey, pnu);
      if (!home) {
        setError("이 주소의 땅을 지도에서 찾지 못했어요. 단지 안의 다른 집 주소로 해 보세요.");
        return;
      }
      const b = boxOf(home.rings);
      const next = await around({ start: pnu, origin: [b.x + b.w / 2, b.y + b.h / 2], around: 120, shapes: new Map() }, 120);
      if (!next.shapes.size) {
        setError("둘레의 땅을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.");
        return;
      }
      setPlace(next);
      setPicked(new Set(guessComplex(pnu, [...next.shapes.values()])));
    } catch (e) {
      setError(vworldMessage(e));
    }
  }

  async function around(p: Place, meters: number): Promise<Place> {
    const [lng, lat] = p.origin;
    const dx = meters / (111_320 * Math.cos((lat * Math.PI) / 180));
    const dy = meters / 110_950;
    const list = await parcelsInBox(mapKey, [lng - dx, lat - dy, lng + dx, lat + dy]);
    const shapes = new Map(p.shapes);
    for (const x of list) {
      const m = toMeters(x.rings, p.origin);
      shapes.set(x.pnu, { ...x, m, box: boxOf(m), d: pathOf(m) });
    }
    return { ...p, around: meters, shapes };
  }

  function widen() {
    if (!place) return;
    setError(null);
    start(async () => {
      try {
        setPlace(await around(place, place.around + STEP_M));
      } catch (e) {
        setError(vworldMessage(e));
      }
    });
  }

  // ── 2. 땅 고르기 ──
  const toggle = (pnu: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (!next.delete(pnu) && next.size < MAX_LOTS) next.add(pnu);
      return next;
    });

  function toReview() {
    if (!place) return;
    const list = [...picked].flatMap((p) => place.shapes.get(p) ?? []);
    setError(null);
    start(async () => {
      try {
        const reply = await checkBuildings(list.map((p) => p.pnu));
        const how = defaultNaming(list.map((p) => p.pnu));
        setNotice(reply.ok ? null : reply.message);
        setTouched(new Set());
        setNaming(how);
        setDraft(makeDraft(list, reply.ok ? new Map(reply.buildings) : null, how));
        setCurrent(null);
      } catch {
        setError("집이 있는 땅을 확인하지 못했어요. 잠시 뒤 다시 해 주세요.");
      }
    });
  }

  // ── 3. 고치기 ──
  /** 건축물대장을 다시 읽습니다. 그 사이 직접 고친 번지·도로명·쓰임은 그대로 둬요 */
  function recheck() {
    if (!draft || !place) return;
    setError(null);
    start(async () => {
      try {
        const reply = await checkBuildings(draft.map((l) => l.pnu));
        setNotice(reply.ok ? null : reply.message);
        if (!reply.ok) return;
        const found = new Map(makeDraft(draft.map((l) => place.shapes.get(l.pnu)!), new Map(reply.buildings), naming).map((l) => [l.pnu, l]));
        setDraft((d) => d && d.map((l) => {
          const f = found.get(l.pnu)!;
          return { ...l, note: f.note, road: l.road || f.road, kind: touched.has(l.pnu) ? l.kind : f.kind };
        }));
      } catch {
        setError("집이 있는 땅을 확인하지 못했어요. 잠시 뒤 다시 해 주세요.");
      }
    });
  }
  const edit = (pnu: string, e: Partial<DraftLot>) => setDraft((d) => d && d.map((l) => (l.pnu === pnu ? { ...l, ...e } : l)));
  function rename(how: Naming) {
    // 직접 고친 번지는 그대로 둡니다
    setDraft((d) => d && d.map((l) => (l.lotNo === lotName(l.pnu, naming) ? { ...l, lotNo: lotName(l.pnu, how) } : l)));
    setNaming(how);
  }

  function save() {
    if (!draft || !place) return;
    const packed = packMap(draft.map((l) => ({ name: l.lotNo, common: l.kind === "common", rings: place.shapes.get(l.pnu)!.m })), place.origin);
    setError(null);
    start(async () => {
      const r = await saveDraft({ w: packed.w, h: packed.h, at: packed.at, place: address.current, lots: draft.map(({ kind, lotNo, jibun, road, name }, i) => ({ kind, lotNo, jibun, road, name, rings: packed.lots[i].rings })) });
      if (r?.error) setError(r.error);
    });
  }

  const pickLots = useMemo(
    (): MapLot[] =>
      [...(place?.shapes.values() ?? [])].map((s) => {
        const on = picked.has(s.pnu);
        return {
          id: s.pnu, d: s.d, label: s.jibun, at: labelAt(s.m, s.jibun), pressed: on, aria: `지번 ${s.jibun}${s.pnu === place?.start ? ", 찾은 주소" : ""}`,
          tone: on ? "fill-moss-600 stroke-white" : "fill-white stroke-faint", text: on ? "fill-white" : "fill-faint",
        };
      }),
    [place, picked],
  );
  const pickView = useMemo(() => {
    const first = place && [...picked].flatMap((p) => place.shapes.get(p)?.m ?? []);
    return first?.length ? pad(boxOf(first), 25) : { x: -120, y: -120, w: 240, h: 240 };
  }, [place, picked]);

  const draftLots = useMemo(
    (): MapLot[] =>
      (draft ?? []).map((l) => {
        const s = place!.shapes.get(l.pnu)!;
        const k = kindOf(l.kind);
        const label = l.kind === "common" ? l.name : l.lotNo;
        return {
          id: l.pnu, d: s.d, label, at: labelAt(s.m, label || "0"), pressed: l.pnu === current, aria: l.kind === "common" ? `지번 ${l.jibun}, ${label || k.label}` : `${label}번지, ${k.label}`,
          tone: cn(k.tone, l.pnu === current && "!stroke-brass [stroke-width:4px]"), text: k.text,
        };
      }),
    [draft, place, current],
  );

  const mapProps = place && { mapKey, base, at: { lng: place.origin[0], lat: place.origin[1], perMeter: 1 } };
  const errorLine = error && <p role="alert" className="text-[14px] text-warn">{error}</p>;

  if (draft && place && mapProps) {
    const n = (k: LotKind) => draft.filter((l) => l.kind === k).length;
    const cur = draft.find((l) => l.pnu === current);
    const known = draft.flatMap((l) => {
      const u = l.kind !== "common" && matchUnit(l, units);
      return u ? [{ l, u }] : [];
    });
    const differ = known.filter(({ l, u }) => u.occupied !== (l.kind === "home"));
    return (
      <div className="space-y-4">
        <StepTitle n={3} title="틀린 곳만 고쳐 주세요">땅을 누르면 번지와 쓰임을 고치고, 관리동이나 놀이터에는 이름을 붙일 수 있어요. 다 지었지만 아직 입주 전인 집은 &lsquo;빈 땅&rsquo;으로 바꿔 주세요.</StepTitle>
        {notice && (
          <div role="alert" className="card space-y-3 bg-amber-50 p-4 text-[14px] ring-1 ring-sun/30">
            <p className="font-bold">집이 있는 땅은 아직 모르는 상태예요</p>
            <p>{notice} 지금은 모두 빈 땅으로 보여요. 다시 찾거나, 지도에서 집이 있는 땅을 눌러 바꿔 주세요.</p>
            <button type="button" className="btn-soft w-full" disabled={busy} onClick={recheck}>{busy ? "찾는 중…" : "다시 찾기"}</button>
          </div>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]" aria-live="polite">
          {KINDS.map((k) => (
            <span key={k.value} className="flex items-center gap-1.5"><svg viewBox="0 0 10 10" className="size-3.5" aria-hidden><rect width="10" height="10" rx="2" className={k.tone} /></svg>{k.label} <b>{n(k.value)}</b></span>
          ))}
        </div>
        <BasePicker state={base} />
        <ParcelMap key="review" {...mapProps} lots={draftLots} view={pad(boxOf(draft.flatMap((l) => place.shapes.get(l.pnu)!.m)), 6)} onPick={(id) => setCurrent(id === current ? null : id)} />
        {cur ? (
          <section className="card space-y-3 p-4">
            <p className="text-[14px] text-mute">지번 {cur.jibun}{cur.note && ` · 건축물대장에는 ${cur.note}`}</p>
            <div className="flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <button key={k.value} type="button" aria-pressed={cur.kind === k.value} className={cur.kind === k.value ? "chip-on" : "chip"} onClick={() => { edit(cur.pnu, { kind: k.value }); setTouched((t) => new Set(t).add(cur.pnu)); }}>{k.label}</button>
              ))}
            </div>
            {cur.kind === "common" ? (
              <label className="label !mb-0">이름 (선택)<input className="input mt-1" value={cur.name} maxLength={10} placeholder="예: 관리동, 놀이터" onChange={(e) => edit(cur.pnu, { name: e.target.value })} /></label>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <label className="label !mb-0">번지<input className="input mt-1" value={cur.lotNo} maxLength={10} onChange={(e) => edit(cur.pnu, { lotNo: e.target.value })} /></label>
                <label className="label !mb-0">도로명<input className="input mt-1" value={cur.road} maxLength={40} placeholder="예: 솔내길 6" onChange={(e) => edit(cur.pnu, { road: e.target.value })} /></label>
              </div>
            )}
          </section>
        ) : (
          <section className="card space-y-2 p-4">
            <p className="text-[14px] font-semibold">단지에서 번지를 어떻게 불러요?</p>
            <div className="flex flex-wrap gap-2">
              {(["bubun", "jibun"] as const).map((how) => {
                const ex = draft.find((l) => !l.pnu.endsWith("0000")) ?? draft[0];
                return <button key={how} type="button" aria-pressed={naming === how} className={naming === how ? "chip-on" : "chip"} onClick={() => rename(how)}>{how === "bubun" ? "뒷번호만" : "지번 그대로"} ({lotName(ex.pnu, how)}번지)</button>;
              })}
            </div>
          </section>
        )}
        {known.length > 0 && (
          <Notice>
            이미 등록한 세대 {known.length}곳은 새로 만들지 않고 비어 있는 지번과 도로명만 채워요.
            {differ.length > 0 && ` 입주 여부가 목록과 다른 곳은 ${differ.map(({ l, u }) => `${l.lotNo}번지(목록은 ${u.occupied ? "입주" : "미입주"})`).join(", ")}이고, 목록에 적힌 대로 둬요.`}
          </Notice>
        )}
        {errorLine}
        <div className="flex gap-2">
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => setDraft(null)}>땅 다시 고르기</button>
          <button type="button" className="btn-primary flex-1" disabled={busy || n("home") + n("empty") === 0 || Boolean(notice && !touched.size)} onClick={save}>{busy ? "저장하는 중…" : "이대로 저장"}</button>
        </div>
      </div>
    );
  }

  if (place && mapProps)
    return (
      <div className="space-y-4">
        <StepTitle n={2} title="우리 단지 땅을 골라 주세요">진하게 칠한 땅이 고른 땅이에요. 빠진 땅은 눌러서 더하고, 우리 단지가 아닌 땅은 다시 눌러 빼 주세요. 단지 안 길과 공원도 함께 고르면 그림이 알아보기 쉬워요.</StepTitle>
        {/* 고를 때마다 보던 자리가 바뀌지 않게, 처음 불러왔을 때와 넓혔을 때만 새로 맞춥니다 */}
        <BasePicker state={base} />
        <ParcelMap {...mapProps} key={`${place.start}:${place.around}`} lots={pickLots} view={pickView} onPick={toggle} />
        <div className="flex items-center justify-between gap-2">
          <p className="text-[14px]" aria-live="polite">고른 땅 <b>{picked.size}</b>곳{picked.size >= MAX_LOTS && <Badge className="ml-2 bg-amber-100 text-amber-800">{MAX_LOTS}곳까지</Badge>}</p>
          {place.around < MAX_AROUND_M && <button type="button" className="chip" disabled={busy} onClick={widen}>둘레 더 보기</button>}
        </div>
        {errorLine}
        <div className="flex gap-2">
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => setPlace(null)}>주소 다시 찾기</button>
          <button type="button" className="btn-primary flex-1" disabled={busy || !picked.size} onClick={toReview}>{busy ? "불러오는 중…" : "집이 있는 땅 찾기"}</button>
        </div>
      </div>
    );

  return (
    <div className="space-y-4">
      {intro}
      <Script src="https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js" strategy="afterInteractive" />
      <StepTitle n={1} title="단지 안의 집 주소 하나만 알려 주세요">국토교통부 지도와 건축물대장으로 번지, 도로명, 집이 있는 땅을 채워 배치도 초안을 그려요. 저장하기 전에 고칠 수 있어요.</StepTitle>
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={openSearch}><Search size={18} strokeWidth={1.9} aria-hidden />{busy ? "땅을 불러오는 중…" : "주소 찾기"}</button>
      {errorLine}
      <div ref={box} className={cn("h-[420px] overflow-hidden rounded-2xl bg-white shadow-[var(--shadow-card)]", !searching && "hidden")} />
      <Notice>지도와 땅 모양, 번지는 국토교통부 브이월드, 집 정보는 건축물대장에서 가져와요. 소유자 이름은 가져오지 않아요. 저장한 배치도는 승인된 단지 회원만 봐요.</Notice>
    </div>
  );
}

function StepTitle({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  // 단계가 바뀌면 새 제목부터 보이게
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (n > 1) top.current?.scrollIntoView();
  }, [n]);
  return (
    <div ref={top} className="scroll-mt-20">
      <p className="eyebrow">{n} / 3</p>
      <h2 className="mt-1 font-display text-[22px] font-semibold leading-snug">{title}</h2>
      <p className="mt-1.5 text-[14px] leading-relaxed text-mute">{children}</p>
    </div>
  );
}
