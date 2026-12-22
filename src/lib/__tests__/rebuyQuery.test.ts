import { test } from "node:test";
import assert from "node:assert/strict";
import { rebuyQuery, rebuySearchUrl } from "../rebuyQuery";

const p = (x: Partial<Parameters<typeof rebuyQuery>[0]>) => ({ name: "", brand: null, model: null, spec: null, shop: null, ...x });

test("규격 칸에 적은 제품명을 검색어에 넣는다", () => {
  assert.equal(rebuyQuery(p({ name: "페인트 외벽", spec: "숲으로 올인원 18L 백색" })), "페인트 외벽 숲으로 올인원 백색");
  assert.equal(rebuyQuery(p({ name: "페인트 외벽", spec: "외벽용(숲으로)" })), "페인트 외벽 외벽용 숲으로");
});

test("크기만 적힌 규격은 넣지 않는다", () => {
  for (const spec of ["60cm", "900*300*250", "5m · 6500K · 12W · IP65", "R10", "H186", "폭900 높이 1860", "대", "미정", "-"])
    assert.equal(rebuyQuery(p({ name: "화분", spec })), "화분", spec);
});

test("모델번호처럼 생긴 규격은 남긴다", () => {
  assert.equal(rebuyQuery(p({ name: "타일 접착제", spec: "X18 25kg" })), "타일 접착제 X18");
  assert.equal(rebuyQuery(p({ name: "간접조명", spec: "T5 3인치" })), "간접조명 T5 3인치");
});

test("구매처가 브랜드이기도 하면 앞에 붙인다", () => {
  assert.equal(rebuyQuery(p({ name: "주방가구 모던500 화이트", shop: "한샘" })), "한샘 주방가구 모던500 화이트");
  assert.equal(rebuyQuery(p({ name: "에어컨 실내기", shop: "LG / 우리설비" })), "LG 에어컨 실내기");
});

test("그냥 가게 이름은 붙이지 않는다", () => {
  for (const shop of ["개별구매", "우리동네타일", "쿠팡", "ALGO조명"]) assert.equal(rebuyQuery(p({ name: "욕실 타일", shop })), "욕실 타일", shop);
});

test("이미 다른 브랜드가 적혀 있으면 구매처를 붙이지 않는다", () => {
  assert.equal(rebuyQuery(p({ name: "인덕션 밀레 3구", shop: "한샘" })), "인덕션 밀레 3구");
  assert.equal(rebuyQuery(p({ name: "인덕션", spec: "밀레", shop: "한샘" })), "인덕션 밀레");
  assert.equal(rebuyQuery(p({ name: "책장", brand: "우드공방", shop: "한샘" })), "우드공방 책장");
});

test("같은 말을 두 번 넣지 않고, 모델번호가 여럿이면 첫 번째만 쓴다", () => {
  assert.equal(rebuyQuery(p({ name: "한샘 싱크볼 AB12", brand: "한샘", model: "AB12", spec: "싱크볼" })), "한샘 싱크볼 AB12");
  assert.equal(rebuyQuery(p({ name: "도어", model: "YA-1 / YB-2" })), "도어 YA-1");
});

test("검색 주소", () => {
  assert.equal(rebuySearchUrl(p({ name: "화분", spec: "토분" })), `https://search.shopping.naver.com/search/all?query=${encodeURIComponent("화분 토분")}`);
});
