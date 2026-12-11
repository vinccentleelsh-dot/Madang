import { test } from "node:test";
import assert from "node:assert/strict";
import { amountsIn, importChat, maskText, parseKakao } from "../kakaoImport";
import { questionToTask, resolveDates, tidyBody, tidySentence } from "../kakaoTidy";

const CHAT = `우리단지 12 카카오톡 대화
저장한 날짜 : 2026년 12월 11일 오전 7:23


2026년 5월 26일 오후 1:41
2026년 5월 26일 오후 1:41, 홍길동선생님(초록이네) : 안녕하세요 조합원님들!
관리비는 카카오뱅크 3333-01-1234567 으로 보내 주세요. 대형쓰레기통 비밀번호는 1234*입니다.
문의는 010-1234-5678 로 주세요.
2026년 5월 26일 오후 1:45, 김철수 : 네 감사합니다
2026년 5월 27일 오후 3:51, 홍길동선생님(초록이네) : 파일: 크린넷(내일)견적.pdf
2026년 5월 29일 오후 5:45, 홍길동선생님(초록이네) : 금일 크린넷 수리 완료했습니다.
견적가에서 조금 네고하여 60만원에 했습니다. 보증기간은 1년 입니다.
2026년 5월 29일 오후 5:50, 홍길동선생님(초록이네) : 크린넷은 내일이란 업체로 수리 진행 했습니다.
2026년 6월 21일 오후 2:49, 김철수 : 공용 예초기를 빌릴수 있나요? 누구에게 문의해야하나요?
2026년 6월 21일 오후 2:52, 이영희 : 관리동 옆 창고에서 꺼내다 쓰시면 됩니다. 배터리는 관리동안에 있습니다
2026년 10월 27일 오전 10:29, 홍길동선생님(초록이네) : 톡게시판 '투표': 단지내 옹벽 곰팡이 제거 작업 찬반투표
2026년 10월 28일 오전 10:00, 홍길동선생님(초록이네) : 톡게시판 '투표 종료': 단지내 옹벽 곰팡이 제거 작업 찬반투표
2026년 11월 22일 오후 2:49, 김철수 : 혹시 관리동 수도가 안나오는데. 이유를 아시는분이 계실까요?
`;

test("대화 줄을 읽고 여러 줄 메시지를 이어 붙인다", () => {
  const { messages } = parseKakao(CHAT);
  assert.equal(messages.length, 10);
  assert.equal(messages[0].date, "2026-05-26");
  assert.equal(messages[0].time, "13:41");
  assert.match(messages[0].text, /010-1234-5678/);
});

test("아이폰 형식도 읽는다", () => {
  const { messages } = parseKakao("2026. 7. 28. 오전 9:05, 홍길동 : 안녕하세요\n두 번째 줄");
  assert.equal(messages.length, 1);
  assert.equal(messages[0].time, "09:05");
  assert.equal(messages[0].text, "안녕하세요\n두 번째 줄");
});

test("계좌·전화·비밀번호·이름을 가리고 날짜는 남긴다", () => {
  const r = maskText("홍길동님 3333-01-1234567, 010-1234-5678, 비밀번호는 499499# 2026-05-26", ["홍길동"]);
  assert.ok(r.masked);
  assert.doesNotMatch(r.text, /3333|5678|499499|홍길동/);
  assert.match(r.text, /2026-05-26/);
});

test("금액을 읽는다", () => {
  assert.deepEqual(amountsIn("견적 190만원, 캔당 53,500원"), [1900000, 53500]);
  assert.deepEqual(amountsIn("총 천만원 중 사백만원"), [10000000, 4000000]);
});

test("후보를 종류별로 뽑는다", () => {
  const { candidates, stats } = importChat(CHAT);
  assert.equal(stats.people, 3);
  const by = (k: string) => candidates.filter((c) => c.kind === k);
  assert.equal(by("decision")[0]?.title, "단지내 옹벽 곰팡이 제거 작업 찬반투표");
  assert.equal(by("doc")[0]?.title, "크린넷(내일)견적");
  assert.ok(by("vendor").some((c) => c.title === "내일"));
  assert.ok(by("spend").some((c) => c.amount === 600000));
  assert.ok(by("equipment").some((c) => c.title === "예초기"));
  assert.ok(by("todo").some((c) => c.title.includes("관리동 수도")));
  // 답이 달린 질문은 할 일로 뽑지 않는다
  assert.ok(!by("todo").some((c) => c.title.includes("예초기")));
  for (const c of candidates) assert.doesNotMatch(c.body + c.title, /3333-01|010-1234|1234\*|홍길동/);
});

test("가져온 내용에 대화 흔적이 남지 않는다", () => {
  const { candidates } = importChat(CHAT);
  for (const c of candidates) {
    const text = c.title + "\n" + c.body;
    // 인사·감사·자기소개·이모티콘·가림 표시·날짜 꼬리표가 없어야 합니다
    assert.doesNotMatch(text, /안녕하세요|감사합니다|번지\s?○○○|○○○|가림\)|\[20\d\d-|[ㅎㅋ]{2}|\^\^/, `${c.kind}: ${text}`);
    assert.doesNotMatch(text, /(습니다|어요|세요)$/m, `${c.kind}: ${text}`);
  }
  const spend = candidates.find((c) => c.kind === "spend" && c.amount === 600000)!;
  assert.match(spend.title, /^크린넷 수리 완료/);
  assert.match(spend.body, /보증기간은 1년/);
});


test("문장을 메모체로 다듬는다", () => {
  assert.equal(tidySentence("금일 크린넷 수리 완료했습니다."), "금일 크린넷 수리 완료");
  assert.equal(tidySentence("발수제는 관리동 창고에 보관중입니다."), "발수제는 관리동 창고에 보관중");
  assert.equal(tidySentence("다음주 월요일부터 공사 시작 합니다."), "다음주 월요일부터 공사 시작");
  assert.equal(tidySentence("계약금 30프로 송금 후 진행 하겠습니다"), "계약금 30프로 송금 후 진행 예정");
  assert.equal(tidySentence("역전송 비용이 커서 현실적으로 어렵다고 합니다"), "역전송 비용이 커서 현실적으로 어려움");
  assert.equal(tidySentence("제설장비는 사용후 제자리로 갖다주세요^^"), "제설장비는 사용후 제자리로 갖다 줄 것");
  assert.equal(tidySentence("고생 많으셨습니다!!"), "");
  assert.equal(tidySentence("33번지 ○○○입니다."), "");
  assert.equal(tidySentence("안녕하세요 조합원님들!"), "");
  assert.equal(tidySentence("투표 부탁드립니다"), "");
});

test("오늘·내일을 실제 날짜로 바꾸고 업체 이름 '내일'은 그대로 둔다", () => {
  assert.equal(resolveDates("금일 10시부터 검사", "2026-06-10"), "6월 10일 10시부터 검사");
  assert.equal(resolveDates("내일부터 작업", "2026-10-28"), "10월 29일부터 작업");
  assert.equal(resolveDates("이번주 토요일 작업", "2026-11-10"), "11월 14일 작업");
  assert.equal(resolveDates("내일이란 업체로 진행", "2026-05-29"), "내일이란 업체로 진행");
  assert.equal(resolveDates("크린넷(내일)견적", "2026-05-29"), "크린넷(내일)견적");
});

test("인사와 대화체를 뺀 본문", () => {
  const body = tidyBody("안녕하세요. 33번지 ○○○입니다. 다름이 아니오라 오늘 크린넷 공사 마무리 했구요. 전기만 연결하면 마무리 될거 같습니다. 감사합니다 ^^", "2026-10-26");
  assert.equal(body, "- 10월 26일 크린넷 공사 마무리\n- 전기만 연결하면 마무리 될 것으로 보임");
  assert.equal(questionToTask("혹시 관리동 수도가 안나오는데. 이유를 아시는분이 계실까요?", "2026-11-22"), "관리동 수도가 안나옴 원인 확인");
});

test("단지 안내 파일을 후보로 읽는다", async () => {
  const { guideToImport } = await import("../guideFile");
  const file = JSON.stringify({
    format: "madang-complex-guide",
    label: "테스트 단지 안내",
    items: [
      { kind: "vendor", title: "내일", fields: { contact: "010-1111-2222", work: "크린넷 수리", "bad key": "x" } },
      { kind: "doc", title: "정관", status: "missing" },
      { kind: "notice", title: "지원하지 않는 종류" },
      { kind: "wiki", title: "", body: "제목 없음" },
    ],
  });
  const r = guideToImport(file, "2026-12-11")!;
  assert.equal(r.label, "테스트 단지 안내");
  assert.equal(r.candidates.length, 2);
  assert.deepEqual(r.candidates[0].fields, { contact: "010-1111-2222", work: "크린넷 수리" });
  assert.equal(r.candidates[1].itemStatus, "missing");
  assert.equal(guideToImport("{\"format\":\"other\"}", "2026-12-11"), null);
  assert.equal(guideToImport("not json", "2026-12-11"), null);
});
