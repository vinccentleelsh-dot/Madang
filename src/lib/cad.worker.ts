// DWG를 PDF로 바꾸는 일은 오래 걸려서 화면과 따로 돌아요. 도면은 이 기기를 떠나지 않아요.
//
// dwg.wasm은 dwg-render(MIT)의 읽는 부분이에요. 밖에서 받는 함수가 하나도 없는 WebAssembly라
// 네트워크나 저장소에 닿을 길이 없고, 받은 바이트로 셈만 해요 (scripts/copy-pdfjs.mjs가 확인하고 복사).
import { cadToPdf, unitsPerPt, type Stamp, type Tools } from "./cadPdf";
import { findSheets, parseCad } from "./cadSheets";

type Reader = { memory: WebAssembly.Memory; reserve(n: number): number; convert(at: number, n: number, name: number, nameN: number, tab: number, tabN: number, format: number, full: number): number; length(): number };
const SVG = 1;

async function readDwg(wasm: ArrayBuffer, file: Uint8Array): Promise<{ svg: string; version: string }> {
  const { instance } = await WebAssembly.instantiate(wasm, {});
  const x = instance.exports as unknown as Reader;
  const at = x.reserve(file.length) >>> 0;
  new Uint8Array(x.memory.buffer, at, file.length).set(file);
  const from = x.convert(at, file.length, at, 0, at, 0, SVG, 0) >>> 0;
  const text = new TextDecoder().decode(new Uint8Array(x.memory.buffer, from, x.length() >>> 0));
  if (text[0] !== "+") throw new Error(text.slice(1));
  const end = text.indexOf("\n");
  return { svg: text.slice(end + 1), version: String(JSON.parse(text.slice(1, end)).version) };
}

const PX = 56; // 도장에 그리는 글자 크기
const PAD = 4;
const MAX_W = 4000;
const FONT = `"Arial Narrow", Arial, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif`;

function tools(): Tools {
  const canvas = new OffscreenCanvas(MAX_W, 96), c = canvas.getContext("2d", { willReadFrequently: true })!;
  return {
    stamp(text): Stamp | null {
      c.font = `${PX}px ${FONT}`;
      const full = c.measureText(text), px = full.width > MAX_W - 2 * PAD ? (PX * (MAX_W - 2 * PAD)) / full.width : PX;
      if (px !== PX) c.font = `${px}px ${FONT}`;
      const box = c.measureText(text), up = Math.ceil(box.actualBoundingBoxAscent) + PAD, left = Math.max(0, Math.ceil(box.actualBoundingBoxLeft)) + PAD;
      const w = Math.min(MAX_W, left + Math.ceil(Math.max(box.width, box.actualBoundingBoxRight)) + PAD), h = Math.min(canvas.height, up + Math.ceil(Math.max(0, box.actualBoundingBoxDescent)) + PAD);
      if (!(box.width > 0) || h <= 2 * PAD) return null;
      c.clearRect(0, 0, w, h);
      c.fillText(text, left, up);
      const data = c.getImageData(0, 0, w, h).data, row = Math.ceil(w / 8), bits = new Uint8Array(row * h).fill(255);
      let ink = false;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 110) {
        bits[y * row + (x >> 3)] &= ~(128 >> (x & 7));
        ink = true;
      }
      return ink ? { bits, w, h, left: -left / px, base: -up / px, wide: w / px, tall: h / px, advance: box.width / px } : null;
    },
    async pixels(png) {
      try {
        const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0))], { type: "image/png" }));
        const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
        const p = new OffscreenCanvas(w, h).getContext("2d")!;
        p.fillStyle = "#fff";
        p.fillRect(0, 0, w, h);
        p.drawImage(bmp, 0, 0, w, h);
        const d = p.getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3);
        for (let i = 0, j = 0; i < d.length; i += 4) {
          rgb[j++] = d[i];
          rgb[j++] = d[i + 1];
          rgb[j++] = d[i + 2];
        }
        return { rgb, w, h };
      } catch {
        return null;
      }
    },
  };
}

const post = (m: unknown, move: Transferable[] = []) => (self as unknown as { postMessage(m: unknown, move: Transferable[]): void }).postMessage(m, move);

self.onmessage = async (e: MessageEvent<{ wasm: ArrayBuffer; file: Uint8Array }>) => {
  try {
    const { svg, version } = await readDwg(e.data.wasm, e.data.file);
    const cad = parseCad(svg, version);
    const sheets = findSheets(cad), pdf = await cadToPdf(cad, sheets, tools());
    post({ pdf, units: unitsPerPt(cad, sheets) }, [pdf.buffer]);
  } catch (err) {
    post({ error: err instanceof Error ? err.message : String(err) });
  }
};
