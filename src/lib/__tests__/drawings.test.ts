import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_DRAWING, PART_SIZE, fileProblem, guessFromName, headMatches, kindOr, partBytes, partCount, sizeLabel, stageOr, typeOf } from "../drawings";

test("파일 이름에서 도면 이름과 종류를 짐작해요", () => {
  const kinds: Record<string, string> = {
    "1층 평면도.pdf": "plan",
    "2층.jpg": "plan",
    "1층_전기_평면도.pdf": "electric",
    "우수 배관 배치도.dwg": "plumbing",
    "배치도.pdf": "site",
    "정면 입면도.pdf": "elevation",
    "기초 구조도.pdf": "structure",
    "조경 계획.pdf": "garden",
    "준공도면.pdf": "set",
    "실시설계 전기 포함.pdf": "set",
    "IMG_1234.JPG": "etc",
  };
  for (const [name, kind] of Object.entries(kinds)) assert.equal(guessFromName(name).kind, kind, name);
  assert.equal(guessFromName("1층_전기_평면도.pdf").title, "1층 전기 평면도");
  assert.equal(guessFromName("준공도면.pdf").stage, "built");
  assert.equal(guessFromName(".pdf").title, "도면");
});

test("맥에서 온 풀어 쓴 한글 이름도 알아봐요", () => {
  assert.deepEqual(guessFromName("1층 평면도.pdf".normalize("NFD")), { title: "1층 평면도", kind: "plan", stage: null });
});

test("올릴 수 있는 형식과 크기", () => {
  assert.equal(fileProblem("도면.PDF", 10), null);
  assert.equal(fileProblem("도면.dwg", MAX_DRAWING), null);
  assert.match(fileProblem("도면.svg", 10)!, /PDF/);
  assert.match(fileProblem("도면", 10)!, /PDF/);
  assert.match(fileProblem("도면.pdf", MAX_DRAWING + 1)!, /30MB/);
  assert.ok(fileProblem("도면.pdf", 0));
  assert.equal(typeOf("a.constructor"), undefined);
});

test("조각 크기를 모두 더하면 파일 크기예요", () => {
  for (const size of [1, PART_SIZE - 1, PART_SIZE, PART_SIZE + 1, MAX_DRAWING]) {
    const n = partCount(size);
    const sizes = Array.from({ length: n }, (_, i) => partBytes(size, i));
    assert.equal(sizes.reduce((a, b) => a + b, 0), size);
    assert.ok(sizes.every((s) => s > 0 && s <= PART_SIZE));
  }
});

test("첫머리가 확장자와 다르면 걸러요", () => {
  const b = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  assert.ok(headMatches("a.pdf", b("%PDF-1.7\n")));
  assert.ok(headMatches("a.jpeg", b("\xff\xd8\xff\xe0")));
  assert.ok(headMatches("a.dwg", b("AC1032")));
  assert.ok(headMatches("a.webp", b("RIFF\0\0\0\0WEBP")));
  assert.ok(!headMatches("a.pdf", b("<html>")));
  assert.ok(!headMatches("a.png", b("%PDF-1.7")));
});

test("모르는 값은 기본값으로", () => {
  assert.equal(kindOr("plan"), "plan");
  assert.equal(kindOr("x"), "etc");
  assert.equal(stageOr("built"), "built");
  assert.equal(stageOr(""), null);
  assert.equal(sizeLabel(500), "1KB");
  assert.equal(sizeLabel(1.25 * 1024 * 1024), "1.3MB");
  assert.equal(sizeLabel(MAX_DRAWING), "30MB");
});
