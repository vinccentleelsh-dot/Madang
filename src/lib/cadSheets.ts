// DWG 도면을 장으로 나누기: dwg-render가 내놓은 그림(SVG 글자)을 읽어 선·글자·장 테두리를 찾아요. (DOM 없음)
//
// CAD 도면은 모형 공간 하나에 여러 장을 늘어놓고 그린 것이 많아요. A1·A3 용지는 가로세로 비가 1.414라서
// 그 비율의 네모 테두리를 장 하나로 봐요.

export type Box = { x0: number; y0: number; x1: number; y1: number };
type Matrix = [number, number, number, number, number, number];
/** 선 묶음이나 칠한 면. 도형마다 xy의 [from, to) 자리를 써요 */
export type CadPath = { fill: boolean; color: string; alpha: number; width: number; shapes: { from: number; to: number; closed: boolean; box: Box }[] };
export type CadText = { text: string; m: Matrix; size: number; anchor: "start" | "middle" | "end"; color: string };
export type CadImage = { png: string; w: number; h: number; m: Matrix };
export type Cad = { box: Box; xy: number[]; items: (CadPath | CadText | CadImage)[] };
export type Sheet = { name: string; box: Box };

/** 도면 화면의 바탕색. 이 색으로 칠한 면은 뒤를 가리는 흰 종이예요 */
const BACK = "#212830";

const attr = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
const matrixOf = (tag: string): Matrix | null => {
  const m = /^matrix\(([^)]*)\)$/.exec(attr(tag, "transform") ?? "")?.[1].split(/[\s,]+/).map(Number);
  return m?.length === 6 && m.every(Number.isFinite) ? (m as Matrix) : null;
};
const at = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescape = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, x, n) => (n ? (ENTITY[n] ?? all) : String.fromCodePoint(d ? Number(d) : parseInt(x, 16))));

export function parseCad(svg: string, version: string): Cad {
  const [x, y, w, h] = (/viewBox="([^"]*)"/.exec(svg)?.[1] ?? "").split(" ").map(Number);
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) throw new Error("no drawing");
  const cad: Cad = { box: { x0: x, y0: y, x1: x + w, y1: y + h }, xy: [], items: [] };
  const pictures = new Map<string, { png: string; w: number; h: number }>();
  const tags = /<(path|text|image|use)\b[^>]*>/g;
  for (let t = tags.exec(svg); t; t = tags.exec(svg)) {
    const tag = t[0];
    if (t[1] === "path") {
      const p = readPath(tag, cad.xy);
      if (p.shapes.length) cad.items.push(p);
    } else if (t[1] === "text") {
      const text = fixKorean(unescape(svg.slice(tags.lastIndex, svg.indexOf("<", tags.lastIndex))), version).trim();
      const m = matrixOf(tag), size = Number(attr(tag, "font-size")), a = attr(tag, "text-anchor");
      if (text && m && size > 0) cad.items.push({ text: text.slice(0, 500), m, size, anchor: a === "middle" || a === "end" ? a : "start", color: paperColor(attr(tag, "fill") ?? "#ffffff") });
    } else if (t[1] === "image") {
      const png = /^data:image\/png;base64,(.*)$/.exec(attr(tag, "href") ?? "")?.[1];
      if (png) pictures.set(`#${attr(tag, "id")}`, { png, w: Number(attr(tag, "width")), h: Number(attr(tag, "height")) });
    } else {
      const pic = pictures.get(attr(tag, "href") ?? ""), m = matrixOf(tag);
      if (pic && m) cad.items.push({ ...pic, m });
    }
  }
  return cad;
}

function readPath(tag: string, xy: number[]): CadPath {
  const color = attr(tag, "fill"), m = matrixOf(tag), d = attr(tag, "d") ?? "";
  const p: CadPath = {
    fill: color !== undefined,
    color: color === BACK ? "#ffffff" : paperColor(color ?? attr(tag, "stroke") ?? "#ffffff"),
    alpha: Number(attr(tag, "fill-opacity") ?? 1),
    width: Number(attr(tag, "stroke-width") ?? 1),
    shapes: [],
  };
  for (const part of d.split("M")) {
    if (!part) continue;
    const closed = part.includes("Z"), from = xy.length;
    const box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const pair of part.replace(/Z/g, "").split("L")) {
      const cut = pair.trim().indexOf(" ");
      let px = Number(pair.trim().slice(0, cut)), py = Number(pair.trim().slice(cut + 1));
      if (cut < 0 || !Number.isFinite(px) || !Number.isFinite(py)) continue;
      if (m) [px, py] = at(m, px, py);
      xy.push(px, py);
      if (px < box.x0) box.x0 = px;
      if (px > box.x1) box.x1 = px;
      if (py < box.y0) box.y0 = py;
      if (py > box.y1) box.y1 = py;
    }
    if (xy.length > from) p.shapes.push({ from, to: xy.length, closed, box });
  }
  return p;
}

/** 검은 화면용 색을 흰 종이에서 보이게: 흰색은 검정으로, 밝은 색은 어둡게 */
export function paperColor(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#000000";
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  if (Math.min(...c) > 200) return "#000000";
  const light = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], k = light > 130 ? 130 / light : 1;
  return "#" + c.map((v) => Math.round(v * k).toString(16).padStart(2, "0")).join("");
}

// 윈도우 서유럽 글자표(cp1252)에서 0x80~0x9F 자리에 있는 글자
const HIGH = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
/** 오토캐드 2006까지의 DWG는 글자를 윈도우 한글(cp949)로 적는데, 읽는 쪽은 서유럽 글자로 읽어요. 원래 한글로 되돌려요. */
export function fixKorean(s: string, version: string) {
  if (!/^AC10(15|18)$/.test(version) || !/[^\x00-\x7f]/.test(s)) return s;
  const bytes: number[] = [];
  for (const ch of s) {
    const i = HIGH.indexOf(ch), code = ch.codePointAt(0)!;
    if (i < 0 && code > 255) return s; // 이미 제대로 읽은 글자
    bytes.push(i < 0 ? code : 0x80 + i);
  }
  try {
    return new TextDecoder("euc-kr", { fatal: true }).decode(new Uint8Array(bytes));
  } catch {
    return s;
  }
}

// ── 장 나누기 ───────────────────────────────────────────

const A_RATIO = Math.SQRT2;
const MAX_SHEETS = 80;
export const overlap = (a: Box, b: Box) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
const holds = (a: Box, b: Box, e: number) => a.x0 <= b.x0 + e && a.y0 <= b.y0 + e && a.x1 >= b.x1 - e && a.y1 >= b.y1 - e;
const areaOf = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);

/** 용지 비율의 네모인지. 네 점이 모두 네모의 모서리에 있어야 해요 */
function isFrame(xy: number[], s: CadPath["shapes"][number]) {
  const n = (s.to - s.from) / 2;
  if (n !== 5 && !(n === 4 && s.closed)) return false;
  const w = s.box.x1 - s.box.x0, h = s.box.y1 - s.box.y0, r = w / h;
  if (!(Math.abs(r / A_RATIO - 1) < 0.004 || Math.abs(r * A_RATIO - 1) < 0.004)) return false;
  const near = (v: number, a: number, b: number, e: number) => Math.min(Math.abs(v - a), Math.abs(v - b)) < e;
  for (let i = s.from; i < s.to; i += 2) if (!near(xy[i], s.box.x0, s.box.x1, w / 500) || !near(xy[i + 1], s.box.y0, s.box.y1, h / 500)) return false;
  return true;
}

const TITLE = /(도|도면|상세|일람표?|목록표?|개요|면적표|산출표|범례|마감표)$/;
const NOT_TITLE = /(별도|강도|정도|용도|각도|온도|복도|변경도면|수정도면)$/;
/** 표제에 적힌 도면 이름: '1 층 평 면 도'처럼 도면 이름으로 끝나는 글자 가운데 가장 큰 것 */
function titleOf(texts: CadText[]) {
  let best = "", size = 0;
  for (const t of texts) {
    // 한 글자씩 띄어 쓴 표제는 붙여요
    const s = /^(\S{1,2}\s+)+\S{1,2}$/.test(t.text) ? t.text.replace(/\s+/g, "") : t.text.replace(/\s+/g, " ");
    const big = t.size * Math.hypot(t.m[2], t.m[3]);
    if (s.length >= 3 && s.length <= 30 && TITLE.test(s) && !NOT_TITLE.test(s) && big > size) [best, size] = [s, big];
  }
  return best;
}

/** 위 줄부터, 왼쪽에서 오른쪽으로 */
export function findSheets(cad: Cad): Sheet[] {
  let frames: Box[] = [];
  for (const it of cad.items) if ("shapes" in it && !it.fill) for (const s of it.shapes) if (isFrame(cad.xy, s)) frames.push(s.box);
  const biggest = Math.max(0, ...frames.map(areaOf));
  frames = frames.filter((f) => areaOf(f) > biggest / 60).sort((a, b) => areaOf(b) - areaOf(a));
  // 여러 장을 통째로 두른 테두리는 빼고, 장 안쪽의 겹테두리와 작은 네모는 바깥 것 하나로
  const out: Box[] = [];
  for (const f of frames) {
    const e = (f.x1 - f.x0) / 200;
    if (out.some((o) => holds(o, f, e))) continue;
    const inner = frames.filter((g) => g !== f && holds(f, g, e) && areaOf(g) < areaOf(f) * 0.6);
    const apart = inner.filter((g, i) => !inner.slice(0, i).some((o) => holds(o, g, e)));
    if (apart.length > 1 && apart.reduce((s, g) => s + areaOf(g), 0) > areaOf(f) * 0.4) continue;
    out.push(f);
  }
  // 창틀처럼 우연히 비율이 같은 네모를 거르기: 글자가 들어 있고, 도면의 글자 절반 넘게가 장 안에 있어야 해요
  const texts = cad.items.filter((i): i is CadText => "text" in i);
  const within = (b: Box) => texts.filter((t) => t.m[4] >= b.x0 && t.m[4] <= b.x1 && t.m[5] >= b.y0 && t.m[5] <= b.y1);
  const pages = out.filter((b) => within(b).length);
  if (pages.reduce((n, b) => n + within(b).length, 0) < texts.length / 2) return [];
  const rows: Box[][] = [];
  for (const f of pages.sort((a, b) => a.y0 - b.y0)) {
    const row = rows.find((r) => (f.y0 + f.y1) / 2 < r[0].y1);
    if (row) row.push(f);
    else rows.push([f]);
  }
  return rows
    .flatMap((r) => r.sort((a, b) => a.x0 - b.x0))
    .slice(0, MAX_SHEETS)
    .map((box, i) => ({ box, name: titleOf(within(box)) || `${i + 1}번째 장` }));
}
