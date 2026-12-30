import test from "node:test";
import assert from "node:assert/strict";
import { unzlibSync } from "fflate";
import { cadToPdf } from "../cadPdf";
import { findSheets, fixKorean, paperColor, parseCad } from "../cadSheets";

const frame = (x: number, y: number, w: number, h: number) => `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}L${x} ${y}`;
const text = (s: string, x: number, y: number, size = 400) => `<text transform="matrix(1 0 0 1 ${x} ${y})" font-size="${size}" fill="#ffff00" text-anchor="end">${s}</text>`;
const svg = (paths: string, texts = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1000 -1000 130000 80000"><rect x="0" y="0" width="1" height="1" fill="#212830"/><g fill="none"><path vector-effect="non-scaling-stroke" stroke-width="1" stroke="#ffffff" d="${paths}"/></g>${texts}</svg>`;

test("옛 DWG의 깨진 한글을 되돌리고, 다른 글자는 그대로 둔다", () => {
  const broken = [...new Uint8Array([0xc6, 0xf2, 0xb8, 0xe9, 0xb5, 0xb5])].map((b) => String.fromCharCode(b)).join(""); // '평면도'의 cp949
  assert.equal(fixKorean(broken, "AC1018"), "평면도");
  assert.equal(fixKorean(broken, "AC1027"), broken);
  assert.equal(fixKorean("평면도", "AC1018"), "평면도");
  assert.equal(fixKorean("1:100", "AC1018"), "1:100");
  assert.equal(fixKorean("45° 경사".slice(0, 3), "AC1018"), "45°");
});

test("흰 선은 검게, 밝은 색은 종이에서 보이게 어둡게", () => {
  assert.equal(paperColor("#ffffff"), "#000000");
  assert.equal(paperColor("#ff0000"), "#ff0000");
  assert.equal(paperColor("#ffff00"), "#929200");
});

test("용지 비율의 테두리마다 한 장, 이름은 표제에서", () => {
  const cad = parseCad(
    svg(
      frame(42000, 0, 42000, 29700) + frame(0, 0, 42000, 29700) + frame(1000, 1000, 35139, 26612) + frame(0, 40000, 42000, 29700) + frame(-500, -500, 100000, 70711),
      text("1 층 평 면 도", 40000, 29000) + text("주방", 9000, 9000, 900) + text("정면도", 80000, 29000) + text("콘크리트 설계강도", 80000, 9000, 900) + text("비고", 9000, 50000),
    ),
    "AC1027",
  );
  const sheets = findSheets(cad);
  assert.deepEqual(sheets.map((s) => s.name), ["1층평면도", "정면도", "3번째 장"]);
  assert.deepEqual(sheets[1].box, { x0: 42000, y0: 0, x1: 84000, y1: 29700 });
});

test("입면도의 창틀처럼 우연히 비율이 맞는 네모는 장으로 보지 않는다", () => {
  assert.equal(findSheets(parseCad(svg(frame(9000, 9000, 2828, 2000), text("정면도", 40000, 29000)), "AC1027")).length, 0);
});

test("테두리가 없으면 도면 전체가 한 장인 PDF", async () => {
  const cad = parseCad(svg("M0 0L5000 5000", text("거실", 100, 100)), "AC1027");
  assert.equal(findSheets(cad).length, 0);
  const pdf = await cadToPdf(cad, [], { stamp: () => ({ bits: new Uint8Array([0]), w: 8, h: 1, left: 0, base: -1, wide: 2, tall: 1, advance: 2 }), pixels: async () => null });
  const raw = Buffer.from(pdf).toString("latin1");
  assert.match(raw, /^%PDF-1\.5/);
  assert.equal(raw.match(/\/Type\/Page\//g)?.length, 1);
  // 모든 개체의 자리가 목록과 맞아요
  const xref = Number(/startxref\n(\d+)/.exec(raw)![1]);
  const rows = raw.slice(xref).match(/^\d{10} 00000 n/gm)!;
  rows.forEach((r, i) => assert.ok(raw.startsWith(`${i + 1} 0 obj`, Number(r.slice(0, 10)))));
  const page = [...raw.matchAll(/<<\/Filter\/FlateDecode\/Length (\d+)>>\nstream\n/g)][0];
  const body = Buffer.from(unzlibSync(pdf.subarray(page.index + page[0].length, page.index + page[0].length + Number(page[1])))).toString();
  assert.match(body, / m .* l S/);
  assert.match(body, /\/X\d+ Do/);
});

test("읽을 수 없는 그림이면 던진다", () => {
  assert.throws(() => parseCad("<svg></svg>", "AC1027"));
});
