// 장으로 나눈 DWG 도면을 PDF로. 선은 선 그대로라 아무리 크게 봐도 또렷해요.
// 글자는 기기의 글꼴로 한 번 그려 1비트 도장(ImageMask)으로 넣어요. 같은 글자는 하나만 넣고 돌려 써요.
import { zlibSync } from "fflate";
import { overlap, type Box, type Cad, type CadText, type Sheet } from "./cadSheets";

/** 글자를 그린 도장. 1비트가 0인 점이 잉크. left·base는 시작점에서 도장의 왼쪽·위쪽 끝까지, 모두 글자 크기 1에 대한 비율 */
export type Stamp = { bits: Uint8Array; w: number; h: number; left: number; base: number; wide: number; tall: number; advance: number };
export type Tools = { stamp: (text: string) => Stamp | null; pixels: (png: string) => Promise<{ rgb: Uint8Array; w: number; h: number } | null> };

const LONG = 1190.55; // A3 긴 변 (pt)
const num = (v: number) => {
  const s = v.toFixed(2);
  return s.endsWith(".00") ? s.slice(0, -3) : s;
};
const rgb = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(" ");
const latin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
/** PDF 글자열: UTF-16BE */
const text16 = (s: string) => `<FEFF${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

/** 모든 장을 한눈에 보는 것은 무거워서 맨 끝에 */
const pagesOf = (cad: Cad, sheets: Sheet[]): Sheet[] => [...sheets, { name: sheets.length ? "전체 한눈에 보기" : "도면", box: cad.box }];
const withMargin = (f: Box): Box => {
  const m = (f.x1 - f.x0) * 0.006;
  return { x0: f.x0 - m, y0: f.y0 - m, x1: f.x1 + m, y1: f.y1 + m };
};
const scaleOf = (b: Box) => LONG / Math.max(b.x1 - b.x0, b.y1 - b.y0);
/** 장마다 PDF의 1pt가 도면에서 얼마인지 (건축 도면은 대개 mm) */
export const unitsPerPt = (cad: Cad, sheets: Sheet[]) => pagesOf(cad, sheets).map((s) => 1 / scaleOf(withMargin(s.box)));

export async function cadToPdf(cad: Cad, sheets: Sheet[], tools: Tools): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [latin("%PDF-1.5\n%\xe2\xe3\xcf\xd3\n")];
  let size = chunks[0].length;
  const offsets: number[] = [0];
  const push = (b: Uint8Array) => {
    chunks.push(b);
    size += b.length;
  };
  const reserve = () => offsets.push(0) - 1;
  const write = (id: number, dict: string, body?: Uint8Array) => {
    offsets[id] = size;
    if (!body) return push(latin(`${id} 0 obj\n${dict}\nendobj\n`));
    const z = zlibSync(body, { level: 6 });
    push(latin(`${id} 0 obj\n<<${dict}/Filter/FlateDecode/Length ${z.length}>>\nstream\n`));
    push(z);
    push(latin("\nendstream\nendobj\n"));
  };

  const catalog = reserve(), pages = reserve(), outline = reserve();
  const stamps = new Map<string, { id: number; s: Stamp } | null>();
  const stampOf = (text: string) => {
    let got = stamps.get(text);
    if (got === undefined) {
      const s = tools.stamp(text);
      got = s && { id: reserve(), s };
      if (got) write(got.id, `/Type/XObject/Subtype/Image/ImageMask true/BitsPerComponent 1/Interpolate true/Width ${got.s.w}/Height ${got.s.h}`, got.s.bits);
      stamps.set(text, got);
    }
    return got;
  };
  const pictures = new Map<string, number>();
  for (const it of cad.items) {
    if (!("png" in it) || pictures.has(it.png)) continue;
    const p = await tools.pixels(it.png);
    if (!p) continue;
    const id = reserve();
    write(id, `/Type/XObject/Subtype/Image/ColorSpace/DeviceRGB/BitsPerComponent 8/Width ${p.w}/Height ${p.h}`, p.rgb);
    pictures.set(it.png, id);
  }

  const list = pagesOf(cad, sheets);
  const pageIds: number[] = [];
  for (const sheet of list) {
    const page = reserve(), body = reserve();
    const { ops, used, w, h, alphas } = drawSheet(cad, sheet.box, stampOf, pictures);
    write(body, "", latin(ops));
    const x = [...used].map((id) => `/X${id} ${id} 0 R`).join(""), gs = [...alphas].map((a) => `/G${a}<</ca ${a / 100}>>`).join("");
    write(page, `<</Type/Page/Parent ${pages} 0 R/MediaBox[0 0 ${num(w)} ${num(h)}]/Contents ${body} 0 R/Resources<</XObject<<${x}>>/ExtGState<<${gs}>>>>>>`);
    pageIds.push(page);
  }
  const marks = list.map(() => reserve());
  marks.forEach((id, i) => write(id, `<</Title ${text16(list[i].name)}/Parent ${outline} 0 R/Dest[${pageIds[i]} 0 R/Fit]${i ? `/Prev ${marks[i - 1]} 0 R` : ""}${i < marks.length - 1 ? `/Next ${marks[i + 1]} 0 R` : ""}>>`));
  write(outline, `<</Type/Outlines/First ${marks[0]} 0 R/Last ${marks[marks.length - 1]} 0 R/Count ${marks.length}>>`);
  write(pages, `<</Type/Pages/Count ${pageIds.length}/Kids[${pageIds.map((p) => `${p} 0 R`).join(" ")}]>>`);
  write(catalog, `<</Type/Catalog/Pages ${pages} 0 R/Outlines ${outline} 0 R>>`);
  const xref = size;
  push(latin(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${offsets.length}/Root ${catalog} 0 R>>\nstartxref\n${xref}\n%%EOF\n`));

  const out = new Uint8Array(size);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

function drawSheet(cad: Cad, frame: Box, stampOf: (t: string) => { id: number; s: Stamp } | null, pictures: Map<string, number>) {
  const box = withMargin(frame), k = scaleOf(box), w = (box.x1 - box.x0) * k, h = (box.y1 - box.y0) * k;
  const X = (x: number) => num((x - box.x0) * k), Y = (y: number) => num(h - (y - box.y0) * k);
  const ops: string[] = ["1 J 1 j"], used = new Set<number>(), alphas = new Set<number>([100]);
  let stroke = "", fill = "", width = "", alpha = 100;
  const setFill = (color: string, a = 100) => {
    if (color !== fill) ops.push(`${rgb((fill = color))} rg`);
    if (a !== alpha) {
      alphas.add((alpha = a));
      ops.push(`/G${a} gs`);
    }
  };
  const matrix = (id: number, a: number, b: number, c: number, d: number, e: number, f: number) => {
    used.add(id);
    ops.push(`q ${[a, b, c, d].map((v) => v.toFixed(4)).join(" ")} ${num(e)} ${num(f)} cm /X${id} Do Q`);
  };
  for (const it of cad.items) {
    if ("shapes" in it) {
      const seen = it.shapes.filter((s) => overlap(s.box, box));
      if (!seen.length) continue;
      if (it.fill) setFill(it.color, Math.round(it.alpha * 100));
      else {
        if (it.color !== stroke) ops.push(`${rgb((stroke = it.color))} RG`);
        const lw = num(Math.max(0.35, it.width * 0.35));
        if (lw !== width) ops.push(`${(width = lw)} w`);
      }
      for (const s of seen) {
        let line = `${X(cad.xy[s.from])} ${Y(cad.xy[s.from + 1])} m`;
        let last = line.slice(0, -2);
        for (let i = s.from + 2; i < s.to; i += 2) {
          const p = `${X(cad.xy[i])} ${Y(cad.xy[i + 1])}`;
          if (p === last && i < s.to - 2) continue; // 종이에서 같은 점이 되는 것은 건너뛰어요
          line += ` ${(last = p)} l`;
        }
        if (s.to - s.from === 2) line += ` ${last} l`; // 점 하나
        ops.push(it.fill ? line + " h" : line + (s.closed ? " s" : " S"));
      }
      if (it.fill) ops.push("f*");
    } else if ("text" in it) {
      const at = stampAt(it, stampOf);
      if (!at || !overlap(at.box, box)) continue;
      setFill(it.color);
      // 도장은 왼쪽 아래가 (0,0), 오른쪽 위가 (1,1)
      const [o, u, v] = at.corners;
      matrix(at.id, (u[0] - o[0]) * k, -(u[1] - o[1]) * k, (v[0] - o[0]) * k, -(v[1] - o[1]) * k, (o[0] - box.x0) * k, h - (o[1] - box.y0) * k);
    } else {
      const id = pictures.get(it.png), M = it.m;
      const o = [M[2] * it.h + M[4], M[3] * it.h + M[5]];
      const b: Box = { x0: Math.min(o[0], M[4]), x1: Math.max(o[0] + M[0] * it.w, M[4]), y0: Math.min(o[1], M[5]), y1: Math.max(o[1], M[5]) };
      if (id && overlap(b, box)) matrix(id, M[0] * it.w * k, -M[1] * it.w * k, -M[2] * it.h * k, M[3] * it.h * k, (o[0] - box.x0) * k, h - (o[1] - box.y0) * k);
    }
  }
  return { ops: ops.join("\n"), used, w, h, alphas };
}

function stampAt(t: CadText, stampOf: (t: string) => { id: number; s: Stamp } | null) {
  const got = stampOf(t.text);
  if (!got) return null;
  const { s } = got, z = t.size, dx = t.anchor === "start" ? 0 : t.anchor === "end" ? -s.advance : -s.advance / 2;
  const p = (x: number, y: number) => [t.m[0] * x * z + t.m[2] * y * z + t.m[4], t.m[1] * x * z + t.m[3] * y * z + t.m[5]];
  const x0 = dx + s.left, top = s.base, corners = [p(x0, top + s.tall), p(x0 + s.wide, top + s.tall), p(x0, top)];
  const all = [...corners, p(x0 + s.wide, top)], xs = all.map((c) => c[0]), ys = all.map((c) => c[1]);
  return { id: got.id, corners, box: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } };
}
