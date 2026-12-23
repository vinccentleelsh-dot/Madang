"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";

const ZOOMS = [1, 1.5, 2, 3, 4, 6];
const MAX_PIXELS = 16_000_000; // iOS 사파리의 캔버스 한도
const round = "grid size-10 place-items-center rounded-full text-ink hover:bg-sand disabled:opacity-30";

/** 푼 도면을 화면에서 바로 그려요. 휴대폰 브라우저에 PDF 보기가 없어도 되고, 파일을 밖에 남기지 않아요. */
export function Viewer({ file, mime, view, title }: { file: Uint8Array<ArrayBuffer>; mime: string; view: "pdf" | "image"; title: string }) {
  const [z, setZ] = useState(0);
  const [pdf, setPdf] = useState<{ doc: PDFDocumentProxy; names: string[] } | null>(null);
  const [page, setPage] = useState(1);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (view !== "pdf") return;
    let live = true;
    const job = openPdf(file);
    job.then(
      (p) => live && setPdf(p),
      () => live && setErr("이 PDF는 화면에 그리지 못했어요. 내려받아 열어 주세요."),
    );
    return () => {
      live = false;
      job.then((p) => p.doc.loadingTask.destroy(), () => {});
    };
  }, [file, view]);

  if (err) return <p role="alert" className="card p-5 text-[14px] text-warn">{err}</p>;
  const pages = pdf?.doc.numPages ?? 1;

  return (
    <section className="card overflow-hidden" aria-label={title}>
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
        {pages > 1 && (
          <>
            <button type="button" className={round} aria-label="앞 장" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={20} aria-hidden /></button>
            <select aria-label="장 고르기" className="min-w-0 max-w-[60%] flex-1 truncate bg-transparent text-[14px] font-semibold pc:max-w-[420px]" value={page} onChange={(e) => setPage(Number(e.target.value))}>
              {pdf!.names.map((n, i) => <option key={i} value={i + 1}>{i + 1}. {n}</option>)}
            </select>
            <button type="button" className={round} aria-label="다음 장" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={20} aria-hidden /></button>
          </>
        )}
        <span className="flex-1" />
        <button type="button" className={round} aria-label="작게" disabled={z === 0} onClick={() => setZ(z - 1)}><ZoomOut size={19} aria-hidden /></button>
        <button type="button" className={round} aria-label="크게" disabled={z === ZOOMS.length - 1} onClick={() => setZ(z + 1)}><ZoomIn size={19} aria-hidden /></button>
      </div>
      <div className="max-h-[74vh] min-h-48 overflow-auto bg-white">
        {view === "image" ? <Picture file={file} mime={mime} zoom={ZOOMS[z]} title={title} /> : pdf ? <Page doc={pdf.doc} page={page} zoom={ZOOMS[z]} /> : <p className="p-10 text-center text-[14px] text-mute">도면을 그리는 중…</p>}
      </div>
    </section>
  );
}

function Picture({ file, mime, zoom, title }: { file: Uint8Array<ArrayBuffer>; mime: string; zoom: number; title: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([file], { type: mime }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소를 만들고 치우는 일이 한 쌍이라 effect 안에서 해요
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file, mime]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={title} className="max-w-none" style={{ width: `${zoom * 100}%` }} /> : null;
}

async function openPdf(file: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // 실행 파일은 scripts/copy-pdfjs.mjs가 public/pdfjs에 둬요
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  pdfjs.GlobalWorkerOptions.rendererSrc = "/pdfjs/pdf.renderer.min.mjs";
  const doc = await pdfjs.getDocument({
    data: file.slice(), // pdf.js가 가져가 버려서, 내려받기용 원본은 남겨 둬요
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  }).promise;
  // 도면집에 책갈피가 있으면 장 이름으로 써요
  const names = Array.from({ length: doc.numPages }, () => "");
  for (const o of (await doc.getOutline().catch(() => null)) ?? []) {
    const dest = typeof o.dest === "string" ? await doc.getDestination(o.dest) : o.dest;
    if (!dest) continue;
    const at = typeof dest[0] === "number" ? dest[0] : await doc.getPageIndex(dest[0]).catch(() => -1);
    if (at in names) names[at] ||= o.title;
  }
  return { doc, names: names.map((n) => n || "이름 없는 장") };
}

function Page({ doc, page, zoom }: { doc: PDFDocumentProxy; page: number; zoom: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current!.parentElement!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let live = true;
    let stop = () => {};
    (async () => {
      const p = await doc.getPage(page);
      if (!live) return;
      const base = p.getViewport({ scale: 1 });
      const css = (width * zoom) / base.width;
      const dense = Math.min(css * window.devicePixelRatio, Math.sqrt(MAX_PIXELS / (base.width * base.height)));
      const viewport = p.getViewport({ scale: dense });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${width * zoom}px`;
      canvas.style.height = `${base.height * css}px`;
      canvas.style.maxWidth = "none";
      const task = p.render({ canvas, viewport });
      stop = () => task.cancel();
      await task.promise;
      // 다 그린 뒤에 바꿔 끼워서 확대할 때 깜빡이지 않아요
      if (live) {
        box.current?.replaceChildren(canvas);
        setFailed(false);
      }
    })().catch(() => live && setFailed(true));
    return () => {
      live = false;
      stop();
    };
  }, [doc, page, zoom, width]);

  return (
    <>
      {failed && <p role="alert" className="p-5 text-[14px] text-warn">이 장은 그리지 못했어요. 내려받아 열어 주세요.</p>}
      <div ref={box} data-testid="pdf-page" data-page={page} />
    </>
  );
}
