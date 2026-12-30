"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Upload, X } from "lucide-react";
import { Notice } from "@/components/ui";
import { lockInfo, lockPart, type Vault } from "@/lib/drawingCrypto";
import { ACCEPT, DRAWING_KINDS, MAX_DRAWING, PART_SIZE, extOf, fileProblem, guessFromName, headMatches, partCount, sizeLabel, typeOf } from "@/lib/drawings";
import { discardDrawing } from "../actions";
import { VaultGate } from "../VaultGate";

type Item = { key: string; file: File; title: string; kind: string; stage: string | null; error?: string; done?: boolean };

async function call(url: string, init: RequestInit) {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "올리지 못했어요. 잠시 뒤 다시 해 주세요.");
  return j;
}

/** 조각은 연결이 잠깐 끊겨도 이어지도록 한 번 더 보내요. */
async function putPart(url: string, body: Uint8Array<ArrayBuffer>) {
  const init = { method: "PUT", body, headers: { "Content-Type": "application/octet-stream" } };
  try {
    return await call(url, init);
  } catch {
    return call(url, init);
  }
}

const json = (body: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** 조각마다 이 기기에서 잠근 뒤에 보내요. 서버로 가는 것은 크기와 잠긴 내용뿐이에요. */
async function upload(key: CryptoKey, it: Item, onPart: (ratio: number) => void) {
  const { file } = it;
  if (!headMatches(file.name, new Uint8Array(await file.slice(0, 1024).arrayBuffer()))) {
    throw new Error("파일 내용이 확장자와 달라요. 원래 프로그램에서 PDF로 다시 저장해 올려 주세요.");
  }
  const { id } = await call("/api/drawings", json({ size: file.size }));
  try {
    const parts = partCount(file.size);
    for (let n = 0; n < parts; n++) {
      const plain = await file.slice(n * PART_SIZE, (n + 1) * PART_SIZE).arrayBuffer();
      await putPart(`/api/drawings/${id}?part=${n}`, await lockPart(key, id, n, parts, plain));
      onPart((n + 1) / parts);
    }
    const fileName = file.name.normalize("NFC").slice(-200);
    const title = it.title.trim() || guessFromName(fileName).title;
    await call(`/api/drawings/${id}`, json({ info: await lockInfo(key, id, { title, kind: it.kind, stage: it.stage, memo: null, fileName }) }));
  } catch (e) {
    await discardDrawing(id).catch(() => {});
    throw e;
  }
}

export function DrawingUploader({ homeId, vault }: { homeId: string; vault: Vault | null }) {
  return (
    <VaultGate homeId={homeId} vault={vault}>
      {(key) => <Uploader cryptoKey={key} />}
    </VaultGate>
  );
}

function Uploader({ cryptoKey }: { cryptoKey: CryptoKey }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [now, setNow] = useState<{ key: string; ratio: number } | null>(null);
  const busy = now !== null;
  const left = items.filter((it) => !it.done);
  const ready = left.filter((it) => !fileProblem(it.file.name, it.file.size));

  function pick(files: FileList | null) {
    const next = Array.from(files ?? []).map((file) => ({
      key: crypto.randomUUID(),
      file,
      ...guessFromName(file.name),
      error: fileProblem(file.name, file.size) ?? undefined,
    }));
    setItems((cur) => [...cur, ...next]);
  }
  const edit = (key: string, e: Partial<Item>) => setItems((cur) => cur.map((it) => (it.key === key ? { ...it, ...e } : it)));

  async function send() {
    let failed = items.length - items.filter((it) => it.done).length - ready.length;
    for (const it of ready) {
      setNow({ key: it.key, ratio: 0 });
      try {
        await upload(cryptoKey, it, (ratio) => setNow({ key: it.key, ratio }));
        edit(it.key, { done: true, error: undefined });
      } catch (e) {
        failed++;
        edit(it.key, { error: e instanceof Error ? e.message : "올리지 못했어요." });
      }
    }
    setNow(null);
    if (!failed) router.push("/my/drawings");
  }

  return (
    <>
      <label className="card tap flex cursor-pointer flex-col items-center gap-2 px-6 py-9 text-center focus-within:outline-2 focus-within:outline-ink">
        <span className="icon-tile mb-1 size-14"><Upload size={24} strokeWidth={1.7} aria-hidden /></span>
        <span className="font-bold">{items.length ? "도면 더 고르기" : "도면 파일 고르기"}</span>
        <span className="text-[13px] text-mute">PDF, 사진, CAD(DWG·DXF) · 하나에 {sizeLabel(MAX_DRAWING)}까지 · 여러 개를 한 번에 골라도 돼요</span>
        <input
          type="file"
          multiple
          accept={ACCEPT}
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = "";
          }}
        />
      </label>

      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((it) => {
            const type = typeOf(it.file.name);
            const sending = now?.key === it.key;
            return (
              <li key={it.key} className="card space-y-3 p-4">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-[13px] text-mute">{it.file.name.normalize("NFC")} · {sizeLabel(it.file.size)}</p>
                  {it.done ? (
                    <span className="flex items-center gap-1 text-[13px] font-semibold text-ink"><Check size={15} strokeWidth={2.2} aria-hidden />올렸어요</span>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => setItems(items.filter((x) => x.key !== it.key))} className="grid size-8 place-items-center rounded-full text-mute hover:bg-sand" aria-label={`${it.title} 빼기`}>
                      <X size={17} aria-hidden />
                    </button>
                  )}
                </div>
                {type && !it.done && (
                  <div className="grid grid-cols-[minmax(0,1fr)_9.5rem] gap-2">
                    <input className="input" aria-label="도면 이름" value={it.title} maxLength={60} disabled={busy} onChange={(e) => edit(it.key, { title: e.target.value })} />
                    <select className="input" aria-label="도면 종류" value={it.kind} disabled={busy} onChange={(e) => edit(it.key, { kind: e.target.value })}>
                      {DRAWING_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                    </select>
                  </div>
                )}
                {type?.view === "dwg" && !it.done && <p className="text-[13px] text-mute">DWG도 캐드 없이 화면에서 바로 볼 수 있고, PDF로 내려받을 수 있어요.</p>}
                {type && !type.view && !it.done && (
                  <p className="text-[13px] text-mute">{extOf(it.file.name).toUpperCase()}는 보관과 내려받기만 돼요. 설계사무소에 PDF로도 받아 두면 휴대폰에서 바로 볼 수 있어요.</p>
                )}
                {sending && (
                  <div role="progressbar" aria-label="올리는 중" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(now.ratio * 100)} className="h-1.5 overflow-hidden rounded-full bg-sand">
                    <div className="h-full rounded-full bg-ink transition-[width]" style={{ width: `${Math.max(4, now.ratio * 100)}%` }} />
                  </div>
                )}
                {it.error && !sending && <p role="alert" className="text-[13px] text-warn">{it.error}</p>}
              </li>
            );
          })}
        </ul>
      )}

      {left.length > 0 && (
        <button type="button" onClick={send} disabled={busy || ready.length === 0} className="btn-primary w-full">
          {busy ? "잠가서 올리는 중… 화면을 닫지 마세요" : `도면 ${ready.length}개 올리기`}
        </button>
      )}
      <Notice>이 기기에서 내 암호로 잠근 뒤에 올려요. 도면이 없다면 집을 지은 설계사무소나 시공사에 준공 도면 PDF를 달라고 해 보세요.</Notice>
    </>
  );
}
