import assert from "node:assert/strict";
import { test } from "node:test";
import { isProductName, readShared, trimShopName } from "../sharedText";

const N = "https://smartstore.naver.com/shop/products/123?x=1";
test("네이버에서 공유한 제목과 주소: 스토어 이름을 떼고 상품 이름만", () => {
  assert.deepEqual(readShared("LED 라인등 5m 주광색 : 밝은조명", N), { url: N, name: "LED 라인등 5m 주광색", price: null });
});
test("안드로이드는 주소가 text에 섞여 와요", () => {
  assert.deepEqual(readShared("", `[네이버 쇼핑] 원목 벤치 1200\nhttps://naver.me/abc`, ""), { url: "https://naver.me/abc", name: "원목 벤치 1200", price: null });
});
test("상품 화면에서 복사한 글: 가격을 함께", () => {
  assert.deepEqual(readShared("네이버 쇼핑\n정원용 호스릴 20m\n35% 38,900원\n무료배송\nhttps://naver.me/abc"), { url: "https://naver.me/abc", name: "정원용 호스릴 20m", price: 38900 });
});
test("주소만 있으면 이름은 비움", () => {
  assert.deepEqual(readShared("https://naver.me/abc"), { url: "https://naver.me/abc", name: null, price: null });
  assert.equal(readShared("네이버 쇼핑", "https://naver.me/abc").name, null);
  assert.equal(readShared("12,000원", "https://naver.me/abc").name, null);
});
test("이름 속 원과 콜론은 그대로", () => {
  assert.equal(readShared("원형 테이블 800").price, null);
  assert.equal(trimShopName("비율 1:2 몰탈", N), "비율 1:2 몰탈");
  assert.equal(trimShopName("세제 : 리필", "https://a.co.kr/1"), "세제 : 리필");
});
test("막힌 화면의 제목은 상품 이름이 아님", () => {
  for (const s of ["[에러] 에러페이지 - 시스템오류", "네이버 쇼핑", "Access Denied", "네이버플러스 스토어"]) assert.equal(isProductName(s), false, s);
  assert.equal(isProductName("보안등 센서형 10W"), true);
});
