"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Badge, Header } from "@/components/ui";
import { DRAWING_ICON } from "@/components/icons";
import { ConfirmButton } from "@/components/ConfirmButton";
import { SubmitButton } from "@/components/SubmitButton";
import { lockInfo, unlockInfo, unlockPart, type Vault } from "@/lib/drawingCrypto";
import { DRAWING_KINDS, DRAWING_STAGES, LOCK_OVERHEAD, PART_SIZE, extOf, kindOr, partCount, sizeLabel, stageOr, typeOf, type DrawingInfo, type LockedDrawing } from "@/lib/drawings";
import { dwgToPdf } from "@/lib/cadRead";
import { labelOf } from "@/lib/constants";
import { optStr, shortDate, str } from "@/lib/util";
import { deleteDrawing, saveInfo } from "../actions";
import { VaultGate, keepFile, openedFile } from "../VaultGate";
import { Viewer } from "./Viewer";

type Props = { homeId: string; vault: Vault; drawing: LockedDrawing };

export function DrawingDetail(p: Props) {
  // 제목도 잠겨 있어서, 풀기 전에는 이름 대신 '도면'으로 보여요
  const [title, setTitle] = useState("도면");
  return (
    <>
      <Header title={title} back="/my/drawings" />
      <main className="reveal page-wide space-y-5 p-4">
        <VaultGate homeId={p.homeId} vault={p.vault}>
          {(key) => <Opened cryptoKey={key} drawing={p.drawing} onTitle={setTitle} />}
        </VaultGate>
      </main>
    </>
  );
}

async function download(key: CryptoKey, d: LockedDrawing, onRatio: (r: number) => void) {
  const parts = partCount(d.size);
  const res = await fetch(`/api/drawings/${d.id}`);
  if (!res.ok || !res.body) throw new Error("도면을 받지 못했어요. 잠시 뒤 다시 열어 주세요.");
  const all = new Uint8Array(d.size + parts * LOCK_OVERHEAD);
  let got = 0;
  for (const reader = res.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > all.length) throw new Error("도면 파일이 온전하지 않아요.");
    all.set(value, got);
    got += value.length;
    onRatio(got / all.length);
  }
  if (got !== all.length) throw new Error("도면을 받다가 끊겼어요. 다시 열어 주세요.");
  const step = PART_SIZE + LOCK_OVERHEAD;
  const plain = new Uint8Array(d.size);
  for (let n = 0; n < parts; n++) plain.set(await unlockPart(key, d.id, n, parts, all.subarray(n * step, (n + 1) * step)), n * PART_SIZE);
  return plain;
}

function saveAs(file: Uint8Array<ArrayBuffer>, name: string, mime?: string) {
  const url = URL.createObjectURL(new Blob([file], { type: mime }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** DWG는 이 기기 안에서 PDF로 바꿔 보여요. 바꾼 것도 도면처럼 잠글 때까지만 남겨 둬요 */
function DwgViewer({ cryptoKey, id, file, title, pdfName }: { cryptoKey: CryptoKey; id: string; file: Uint8Array<ArrayBuffer>; title: string; pdfName: string }) {
  const [pdf, setPdf] = useState(() => openedFile(`${id}.pdf`));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const kept = openedFile(`${id}.pdf`);
    (kept ? Promise.resolve(kept) : dwgToPdf(file)).then(
      (p) => {
        keepFile(cryptoKey, `${id}.pdf`, p);
        if (live) setPdf(p);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [cryptoKey, id, file]);

  if (failed) return <p role="alert" className="card p-5 text-[14px] text-warn">이 DWG는 이 기기에서 그리지 못했어요. 오토캐드 2000보다 오래된 파일이거나 파일이 깨졌을 수 있어요. 원본은 아래에서 내려받을 수 있어요.</p>;
  if (!pdf) return <div className="card grid h-48 place-items-center p-6 text-center text-[14px] text-mute" role="status">DWG를 볼 수 있게 바꾸는 중…</div>;
  return (
    <div className="space-y-3">
      <Viewer file={pdf} mime="application/pdf" view="pdf" title={title} />
      <button type="button" className="btn-primary w-full" onClick={() => saveAs(pdf, pdfName, "application/pdf")}><Download size={17} strokeWidth={2} aria-hidden />PDF로 내려받기</button>
      <p className="text-[12px] text-mute">DWG를 이 기기에서 PDF로 바꿔 보여 드려요. 글꼴과 선 굵기는 원본과 조금 다를 수 있어요. 공사할 때는 치수를 원본과 맞춰 보세요.</p>
    </div>
  );
}

function Opened({ cryptoKey, drawing, onTitle }: { cryptoKey: CryptoKey; drawing: LockedDrawing; onTitle: (t: string) => void }) {
  const [info, setInfo] = useState<DrawingInfo | null>(null);
  const [file, setFile] = useState(() => openedFile(drawing.id));
  const [ratio, setRatio] = useState(0);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const i = await unlockInfo(cryptoKey, drawing.id, drawing.info).catch(() => null);
      if (!live) return;
      if (!i) return setErr("이 도면은 지금 암호로 열 수 없어요.");
      setInfo(i);
      onTitle(i.title);
    })();
    return () => {
      live = false;
    };
  }, [cryptoKey, drawing.id, drawing.info, onTitle]);

  // 이름을 고쳐도 파일은 다시 받지 않게 따로 받아요. 잠기기 전에 한 번 연 도면은 그대로 써요
  const { id, size } = drawing;
  useEffect(() => {
    let live = true;
    const kept = openedFile(id);
    (kept ? Promise.resolve(kept) : download(cryptoKey, { id, size, info: "", createdAt: "" }, (r) => live && setRatio(r))).then(
      (f) => {
        keepFile(cryptoKey, id, f);
        if (live) setFile(f);
      },
      (e) => live && setErr(e instanceof Error && e.message ? e.message : "도면 파일을 풀지 못했어요."),
    );
    return () => {
      live = false;
    };
  }, [cryptoKey, id, size]);

  if (!info) return <p className="py-10 text-center text-[14px] text-mute" role={err ? "alert" : undefined}>{err || "도면을 불러오는 중…"}</p>;
  const type = typeOf(info.fileName);
  const view = type?.view ?? null;
  const ext = extOf(info.fileName).toUpperCase();
  const Icon = DRAWING_ICON[info.kind] ?? DRAWING_ICON.etc;

  async function save(fd: FormData) {
    const title = str(fd, "title").slice(0, 60);
    if (!title || !info) return;
    const next = { ...info, title, kind: kindOr(str(fd, "kind")), stage: stageOr(str(fd, "stage")), memo: optStr(fd, "memo")?.slice(0, 1000) ?? null };
    await saveInfo(drawing.id, await lockInfo(cryptoKey, drawing.id, next));
    setSaved(true);
  }

  const pdfName = info.fileName.replace(/\.[^.]+$/, "") + ".pdf";

  return (
    <>
      {err ? (
        <p role="alert" className="card p-5 text-[14px] text-warn">{err}</p>
      ) : !file ? (
        <div className="card grid h-48 place-items-center p-6 text-center text-[14px] text-mute">도면을 불러오는 중… {Math.round(ratio * 100)}%</div>
      ) : view === "dwg" ? (
        <DwgViewer cryptoKey={cryptoKey} id={drawing.id} file={file} title={info.title} pdfName={pdfName} />
      ) : view ? (
        <Viewer file={file} mime={type!.mime} view={view} title={info.title} />
      ) : null}

      <section className="card space-y-4 p-5">
        <div className="flex items-center gap-3.5">
          <span className="icon-tile size-11"><Icon size={21} strokeWidth={1.8} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-1.5 font-bold">
              {labelOf(DRAWING_KINDS, info.kind)}
              {info.stage && <Badge>{labelOf(DRAWING_STAGES, info.stage)}</Badge>}
            </p>
            <p className="truncate text-[13px] text-mute">{ext} · {sizeLabel(drawing.size)} · {shortDate(new Date(drawing.createdAt))} 올림</p>
          </div>
        </div>
        {info.memo && <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{info.memo}</p>}
        {!view && <p className="text-[13px] text-mute">{ext}는 이 화면에서 바로 볼 수 없어요. 내려받아 CAD 프로그램에서 열어 주세요.</p>}
        <button type="button" disabled={!file} onClick={() => file && saveAs(file, info.fileName, type?.mime)} className="btn-ghost w-full"><Download size={17} strokeWidth={2} aria-hidden />{view === "dwg" ? "DWG 원본 내려받기" : "내려받기"}</button>
        <p className="text-[12px] text-mute">내려받은 파일은 잠기지 않은 원본이에요. 다 쓰면 지워 주세요.</p>
      </section>

      <details className="card p-4">
        <summary className="cursor-pointer text-[14px] font-semibold">이름·메모 고치기, 지우기</summary>
        <form action={save} className="mt-4 space-y-3">
          <label className="block"><span className="label">도면 이름</span><input name="title" className="input" defaultValue={info.title} key={info.title} required maxLength={60} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="label">종류</span>
              <select name="kind" className="input" defaultValue={info.kind} key={info.kind}>
                {DRAWING_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="label">언제 도면인가요</span>
              <select name="stage" className="input" defaultValue={info.stage ?? ""} key={info.stage}>
                <option value="">잘 몰라요</option>
                {DRAWING_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
          </div>
          <label className="block"><span className="label">메모</span><textarea name="memo" rows={3} className="input" defaultValue={info.memo ?? ""} key={info.memo} maxLength={1000} placeholder="실제와 다른 점 (예: 주방 콘센트는 도면보다 30cm 왼쪽)" /></label>
          <SubmitButton>저장</SubmitButton>
          {saved && <p role="status" className="text-[13px] font-semibold text-ink">저장했어요.</p>}
        </form>
        <form action={deleteDrawing.bind(null, drawing.id)} className="mt-4 border-t border-line pt-3">
          <ConfirmButton className="text-[13px] font-semibold text-warn" message={"이 도면을 지울까요?\n보관한 파일도 함께 사라지고 되돌릴 수 없어요."}>도면 지우기</ConfirmButton>
        </form>
      </details>
    </>
  );
}
