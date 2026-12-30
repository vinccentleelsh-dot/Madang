import type { PDFDocumentProxy } from "pdfjs-dist";
import { readDwg } from "@/lib/cadRead";
import { typeOf } from "@/lib/drawings";
import { MAX_TRACE } from "@/lib/housePlan";
import { openPdf } from "@/lib/openPdf";

/** 밑에 깔 그림 하나. mm는 그림 한 점의 실제 길이 (DWG처럼 아는 경우만) */
export type TraceImage = { jpeg: Uint8Array<ArrayBuffer>; w: number; h: number; mm: number | null };
export type TraceSource = { names: string[]; draw: (page: number) => Promise<TraceImage>; close: () => void };

const SIZES = [2800, 2200, 1700];

/** 사진·PDF·DWG를 밑그림으로 쓸 수 있게 열어요. 모두 이 기기 안에서만 해요. */
export async function openTrace(file: Uint8Array<ArrayBuffer>, name: string): Promise<TraceSource> {
  const type = typeOf(name);
  if (type?.view === "image") {
    const bmp = await createImageBitmap(new Blob([file], { type: type.mime }));
    return { names: [name], close: () => bmp.close(), draw: () => pack(bmp.width, bmp.height, null, async (c, w, h) => c.drawImage(bmp, 0, 0, w, h)) };
  }
  if (type?.view !== "pdf" && type?.view !== "dwg") throw new Error("사진, PDF, DWG만 밑에 깔 수 있어요.");
  const cad = type.view === "dwg" ? await readDwg(file) : null;
  const { doc, names } = await openPdf(cad?.pdf ?? file);
  return { names, close: () => void doc.loadingTask.destroy(), draw: (page) => drawPage(doc, page, cad?.units[page - 1] ?? null) };
}

async function drawPage(doc: PDFDocumentProxy, page: number, unit: number | null) {
  const p = await doc.getPage(page), base = p.getViewport({ scale: 1 });
  // 도면 단위가 mm가 아니면(너비가 터무니없으면) 길이는 사용자가 맞추게 둬요
  const real = unit && base.width * unit > 5_000 && base.width * unit < 400_000 ? unit : null;
  return pack(base.width * 4, base.height * 4, real && real / 4, async (c, w) => {
    await p.render({ canvas: c.canvas, viewport: p.getViewport({ scale: w / base.width }) }).promise;
  });
}

async function pack(w: number, h: number, mm: number | null, paint: (c: CanvasRenderingContext2D, w: number, h: number) => Promise<void> | void): Promise<TraceImage> {
  for (const max of SIZES) {
    const k = Math.min(1, max / Math.max(w, h)), canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#fff";
    c.fillRect(0, 0, canvas.width, canvas.height);
    await paint(c, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.72));
    if (blob && blob.size <= MAX_TRACE) return { jpeg: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height, mm: mm && mm / k };
  }
  throw new Error("그림이 너무 커요. 필요한 부분만 찍은 사진으로 해 보세요.");
}
