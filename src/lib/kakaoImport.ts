/**
 * 카카오톡 '대화 내보내기' 텍스트를 읽어 단지 앱에 넣을 후보를 뽑습니다.
 *
 * 브라우저에서 실행합니다: 원본 대화(실명·계좌·비밀번호가 섞인)는 서버로 보내지 않고,
 * 민감정보를 가린 후보만 운영진이 확인한 뒤 저장합니다.
 * 서버 전용 모듈을 import하지 마세요.
 */

import { dayLabel, joinLines, monthLabel, questionToTask, tidyLines, tidyTitle } from "./kakaoTidy";

export type ChatMsg = { date: string; time: string; author: string; text: string };

export type CandidateKind = "notice" | "decision" | "spend" | "vendor" | "equipment" | "doc" | "wiki" | "todo";

export type Candidate = {
  key: string;
  kind: CandidateKind;
  title: string;
  body: string;
  date: string; // YYYY-MM-DD (처음 나온 날)
  amount?: number; // 원
  due?: string; // YYYY-MM-DD (약속 기한)
  masked?: boolean; // 민감정보를 가렸음
  fields?: Record<string, string>; // 단지 안내 파일에서: 전화번호, 분류 등
  itemStatus?: string; // 단지 안내 파일에서: 서류 상태 등
};

export type ImportResult = {
  stats: { messages: number; people: number; from: string; to: string; skipped: number; source?: string; items?: number };
  candidates: Candidate[];
};

export const CANDIDATE_KINDS: { value: CandidateKind; label: string; hint: string }[] = [
  { value: "notice", label: "공지", hint: "공지 게시판으로" },
  { value: "decision", label: "투표·결정", hint: "결정 기록장으로" },
  { value: "spend", label: "지출", hint: "관리비 장부로" },
  { value: "vendor", label: "업체", hint: "업체 연락처로" },
  { value: "equipment", label: "공용 장비", hint: "장비 목록으로" },
  { value: "doc", label: "서류·도면", hint: "서류·도면 목록으로" },
  { value: "wiki", label: "단지 안내", hint: "단지 안내로" },
  { value: "todo", label: "할 일", hint: "할 일 목록으로" },
];

// ── 1. 대화 읽기 ───────────────────────────────────────────

const pad = (n: number | string) => String(n).padStart(2, "0");
const toTime = (ampm: string, h: string, m: string) => {
  let hh = Number(h) % 12;
  if (ampm === "오후") hh += 12;
  return `${pad(hh)}:${m}`;
};

// 모바일(안드로이드)·PC 텍스트: 2026년 7월 28일 오후 1:51, 이름 : 내용
const RE_KO = /^(\d{4})년 (\d{1,2})월 (\d{1,2})일 (오전|오후) (\d{1,2}):(\d{2}), (.+?) : ([\s\S]*)$/;
// 아이폰: 2026. 7. 28. 오후 1:51, 이름 : 내용
const RE_IOS = /^(\d{4})\. (\d{1,2})\. (\d{1,2})\.? (오전|오후) (\d{1,2}):(\d{2}), (.+?) : ([\s\S]*)$/;
// 윈도우 PC: [이름] [오후 1:51] 내용 (날짜는 구분선에)
const RE_PC = /^\[(.+?)\] \[(오전|오후) (\d{1,2}):(\d{2})\] ([\s\S]*)$/;
const RE_PC_DAY = /^-+ (\d{4})년 (\d{1,2})월 (\d{1,2})일 .+ -+$/;
// 시스템 줄 (날짜 머리글, 초대, 나감 등): 앞에 날짜만 있고 ' : '가 없음
const RE_SYS = /^(\d{4})(년 |\. )(\d{1,2})(월 |\. )(\d{1,2})(일|\.)?( (오전|오후) \d{1,2}:\d{2})?(,.*)?$/;

export function parseKakao(raw: string): { messages: ChatMsg[]; skipped: number } {
  const lines = raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const messages: ChatMsg[] = [];
  let pcDay = "";
  let skipped = 0;
  let last: ChatMsg | null = null;
  for (const line of lines) {
    let m = RE_KO.exec(line) ?? RE_IOS.exec(line);
    if (m) {
      last = { date: `${m[1]}-${pad(m[2])}-${pad(m[3])}`, time: toTime(m[4], m[5], m[6]), author: m[7].trim(), text: m[8] };
      messages.push(last);
      continue;
    }
    const d = RE_PC_DAY.exec(line);
    if (d) {
      pcDay = `${d[1]}-${pad(d[2])}-${pad(d[3])}`;
      last = null;
      continue;
    }
    m = RE_PC.exec(line);
    if (m && pcDay) {
      last = { date: pcDay, time: toTime(m[2], m[3], m[4]), author: m[1].trim(), text: m[5] };
      messages.push(last);
      continue;
    }
    if (RE_SYS.test(line)) {
      last = null;
      skipped++;
      continue;
    }
    if (line === "메시지가 삭제되었습니다." || line.startsWith("저장한 날짜 :")) {
      last = null;
      continue;
    }
    if (last) last.text += "\n" + line;
  }
  for (const msg of messages) msg.text = msg.text.replace(/\s+$/, "");
  return { messages, skipped };
}

// ── 2. 민감정보 가리기 ───────────────────────────────────────

const DOT = "●●●●";
const ROLE_WORDS = new Set(["조합원", "입주민", "관리인", "부녀회", "조합장", "사무장", "이사장", "담당자", "관리자", "시공사", "기술자", "대표님", "업체의", "전기공", "설비공", "회원님", "주민님", "이웃님", "선생님", "사장님", "교수님", "사모님", "총무님", "회장님", "어르신"]);

/** 대화에 나온 사람 이름(호칭·괄호 별명 제외)을 모읍니다. */
export function personNames(messages: ChatMsg[]): string[] {
  const names = new Set<string>();
  for (const { author } of messages) {
    const base = author
      .replace(/\(.*?\)/g, "")
      .replace(/^\d+번지\s*/, "")
      .replace(/(선생님|교수님|사모님|총무님|대표님|회장님|조합장님|사장님|님|씨)+$/, "")
      .replace(/\s+/g, "")
      .trim();
    if (/^[가-힣]{2,4}$/.test(base)) names.add(base);
    else if (/^[가-힣]{5,9}$/.test(base)) {
      // '한빛건축홍길동' '라떼네홍길동'처럼 앞에 붙은 말이 있으면 끝 세 글자를 이름으로 봅니다
      names.add(base.slice(-3));
      const afterNe = base.split("네").at(-1) ?? "";
      if (/^[가-힣]{2,4}$/.test(afterNe)) names.add(afterNe);
    }
    for (const tok of author.replace(/\(.*?\)/g, "").split(/\s+/)) {
      const t = tok.replace(/(선생님|교수님|사모님|총무님|대표님|회장님|조합장님|사장님|님|씨)+$/, "");
      if (/^[가-힣]{3}$/.test(t) && t !== base) names.add(t);
    }
  }
  return [...names].sort((a, b) => b.length - a.length);
}

/** 누가 봐도 안 되는 것(비밀번호, 주민등록번호, 계좌번호)만 가립니다. 업체 전화번호는 남겨야 할 때 씁니다. */
export function maskSecrets(text: string): string {
  let t = text;
  // 비밀번호: '비밀번호 1234*', '비번은 499499#'
  t = t.replace(/(비밀\s?번호|비번|도어락|출입\s?번호)([^\n\d]{0,12})([\d*#]{3,})/g, `$1$2${DOT}`);
  t = t.replace(/(?<![\d-])\d{3,}[#*](?!\d)/g, DOT);
  // 주민등록번호·외국인등록번호
  t = t.replace(/(?<!\d)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\s?-\s?[1-8][\d*]{6}(?!\d)/g, "(주민번호 가림)");
  // 계좌번호: 3333-36-8314735 등 (하이픈 2개 이상, 날짜와 전화번호 제외)
  return t.replace(/(?<![\d-])\d{2,6}-\d{2,6}-\d{2,7}(-\d{1,3})?(?![\d-])/g, (m) =>
    /^(19|20)\d{2}-\d{1,2}-\d{1,2}$|^0\d{1,2}-\d{3,4}-\d{4}$/.test(m) ? m : "(계좌번호 가림)",
  );
}

export function maskText(text: string, names: string[] = []): { text: string; masked: boolean } {
  let t = maskSecrets(text);
  // 전화번호
  t = t.replace(/(?<![\d-])0\d{1,2}[- .]?\d{3,4}[- .]?\d{4}(?![\d-])/g, "(전화번호 가림)");
  // 이메일
  t = t.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "(이메일 가림)");
  // 사람 이름
  for (const n of names) t = t.split(n).join("○○○");
  // 대화에 없던 사람도 '홍길동 사장님'처럼 호칭이 붙으면 가립니다
  t = t.replace(/(?<![가-힣])([가-힣]{3})\s?(사장님|선생님|어르신|씨|님)(?![가-힣])/g, (m, n) => (ROLE_WORDS.has(n) ? m : "○○○"));
  return { text: t, masked: t !== text };
}

// ── 3. 금액 읽기 ───────────────────────────────────────────

const KNUM: Record<string, number> = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };

/** 문장 속 금액(원)을 모두 찾습니다. 예: 190만원, 1,800만원, 53,500원, 천만원, 사백만원 */
export function amountsIn(text: string): number[] {
  const out: number[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(억|천만|백만|만)?\s*원/g;
  for (const m of text.matchAll(re)) {
    const n = Number(m[1].replace(/,/g, ""));
    const unit = m[2] === "억" ? 1e8 : m[2] === "천만" ? 1e7 : m[2] === "백만" ? 1e6 : m[2] === "만" ? 1e4 : 1;
    const v = Math.round(n * unit);
    if (v >= 1000) out.push(v);
  }
  const reK = /([일이삼사오육칠팔구]?)(천|백)\s*만\s*원/g;
  for (const m of text.matchAll(reK)) out.push((KNUM[m[1]] ?? 1) * (m[2] === "천" ? 1e7 : 1e6));
  return out;
}

// ── 4. 후보 뽑기 ───────────────────────────────────────────

const FILLER = /^([*\s]*(안녕하세요|안녕하십니까)\s?.{0,15}|(좋은 아침|감사합니다|감사드립니다|수고하셨습니다|네|넵|다름이 아니라|다름이 아니오라)[^가-힣]*|.{0,25}(번지|네|대표)\s?(입니다|이에요)[.!~^ ]*|[^가-힣]*)$/;
const firstLine = (t: string, max = 40) => {
  const parts = t
    .replace(/^톡게시판 '[^']+':\s*/, "")
    .split(/\n|(?<=[.!?。])\s/)
    .map((x) => x.replace(/^[\s*-]+|[\s*]+$/g, "").trim())
    .filter(Boolean);
  const s = parts.find((x) => !FILLER.test(x)) ?? parts[0] ?? "";
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
};
const norm = (t: string) => t.replace(/[\s\p{P}\p{S}]/gu, "").slice(0, 60);
const isMedia = (t: string) => /^(<사진 읽지 않음>|<동영상 읽지 않음>|이모티콘|사진|동영상|[0-9a-f]{40,}\.(jpg|png|gif|mp4|vcf))/.test(t.trim());

const VENDOR_RE = [
  /\(주\)\s?[가-힣A-Za-z0-9]{2,12}/g,
  /[가-힣A-Za-z0-9]{2,10}(?:테크원|테크윈|테크|종합건설|건설|건축|스틸|안전관리단|설비|조경|산업|인테리어)(?![가-힣])/g,
  /'?([가-힣A-Za-z0-9]{2,8}?)'?(?:이)?란 업체/g,
];
const VENDOR_STOP = /^(설비|건축|건설|조경|산업|인테리어|테크|우리|저희|단지|업체|전기설비|외부)/;
const WORK_RE = /(견적|수리|공사|시공|철거|점검|설치|업체|A\/?S|보증)/;

const EQUIPMENT = [
  { key: "예초기", re: /예초기|애초기/ },
  { key: "제설 장비·염화칼슘", re: /제설|염화칼슘/ },
  { key: "발수제", re: /발수제/ },
  { key: "분무기", re: /분무기|스프레이\s?건/ },
  { key: "고압세척기", re: /고압\s?세척기/ },
  { key: "사다리", re: /사다리(?!차)/ },
];
const PLACE_RE = /(창고|관리동|관리실|관리사무소|보관|가져다|꺼내|반납|빌려|빌릴)/;

const KNOW = ["순서", "주의", "반드시", "꼭 ", "방법", "확인", "kw", "온도", "누수", "배수", "계량기", "한전", "차단기", "오일", "희석", "시공", "보증", "무상", "용량", "변압기", "도면", "곰팡이", "박리", "우수"];
const QUESTION_RE = /(\?|있을까요|있나요|아시는\s?분|어디서|누가 |되나요|인가요|일까요|건가요)/;
const PROMISE_RE = /(\d{1,2})월\s?(\d{1,2})일\s?(까지|에|부터)?[^.\n]{0,40}(하겠습니다|예정|마무리|진행|반출|정리)/;
const SPEND_RE = /(송금|지출|납부|결제|계약금|네고|에 진행|으로 진행|비용은|수리 완료|구매 완료|구매 했|구매했)/;

export function extractCandidates(messages: ChatMsg[]): Candidate[] {
  const names = personNames(messages);
  const out: Candidate[] = [];
  const seen = new Set<string>();
  // 가린 뒤 다듬습니다: 이름이 ○○○로 바뀐 다음에야 호칭까지 깔끔히 지울 수 있어요.
  const lines = (text: string, date: string, opts?: { keepQuestions?: boolean; max?: number }) =>
    tidyLines(maskText(text, names).text, date, opts);
  const title = (text: string, date: string, max = 40) => tidyTitle(maskText(text, names).text, date, max);
  const push = (c: Omit<Candidate, "key" | "masked">, src = "") => {
    if (!c.title || (!c.body && c.kind !== "doc")) return;
    const k = `${c.kind}:${norm(c.title + (c.kind === "notice" || c.kind === "wiki" ? c.body.slice(0, 80) : ""))}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ ...c, key: k, masked: !!src && maskText(src, names).masked });
  };

  // 묶음(업체·장비): 이름별로 정리된 문장을 모읍니다.
  const vendors = new Map<string, { date: string; lines: string[]; amounts: number[] }>();
  const equipment = new Map<string, { date: string; lines: string[] }>();
  const polls = new Map<string, { open: string; close?: string }>();
  const files = new Map<string, string>();
  const addLines = (into: string[], add: string[], max = 5) => {
    for (const l of add) if (into.length < max && !into.includes(l)) into.push(l);
  };

  messages.forEach((msg, i) => {
    const t = msg.text.trim();
    if (!t || isMedia(t)) return;
    const date = msg.date;

    // 톡게시판 투표·공지
    const board = /^톡게시판 '([^']+)':\s*([\s\S]+)$/.exec(t);
    if (board) {
      const [, kind, rest] = board;
      const head = firstLine(rest, 60);
      if (kind === "투표") polls.set(head, { open: date, ...polls.get(head) });
      else if (kind === "투표 종료") polls.set(head, { open: polls.get(head)?.open ?? date, close: date });
      else if (kind === "공지") push({ kind: "notice", title: title(rest, date), body: joinLines(lines(rest, date)), date }, rest);
      return;
    }
    // 파일
    const file = /^파일:\s*(.+)$/.exec(t);
    if (file) {
      if (!files.has(file[1])) files.set(file[1], date);
      return;
    }

    const amounts = amountsIn(t);

    // 공지: 길고 안내하는 글
    if (t.length >= 120 && /(안내|공지|알려\s?드|부탁\s?드립니다|예정입니다|공유\s?드립니다)/.test(t)) {
      push({ kind: "notice", title: title(t, date), body: joinLines(lines(t, date)), date }, t);
    }

    // 지출: 금액 + 돈이 나간 말
    if (amounts.length && SPEND_RE.test(t) && t.length < 600 && !/(잔액|(현재|지금)\s?[^.\n]{0,20}관리비)/.test(t)) {
      push({ kind: "spend", title: title(t, date, 50), body: joinLines(lines(t, date, { max: 5 })), date, amount: Math.max(...amounts) }, t);
    }

    // 업체
    if (WORK_RE.test(t)) {
      for (const re of VENDOR_RE) {
        for (const m of t.matchAll(re)) {
          const name = (m[1] ?? m[0]).replace(/^'|'$/g, "").replace(/(측에서|측|에서|에게|에|이|가|은|는|을|를|과|와)$/, "").trim();
          if (name.length < 2 || VENDOR_STOP.test(name)) continue;
          const v = vendors.get(name) ?? { date, lines: [], amounts: [] };
          const about = lines(t, date).filter((l) => l.includes(name) || WORK_RE.test(l) || /\d/.test(l));
          addLines(v.lines, about);
          v.amounts.push(...amounts);
          vendors.set(name, v);
        }
      }
    }

    // 공용 장비
    for (const e of EQUIPMENT) {
      if (e.re.test(t) && PLACE_RE.test(t)) {
        const v = equipment.get(e.key) ?? { date, lines: [] };
        addLines(v.lines, lines(t, date).filter((l) => e.re.test(l)));
        // 바로 다음 답에 위치가 나오면 함께 담습니다 ("관리동 옆 창고에 있어요")
        const next = messages[i + 1];
        if (next && next.author !== msg.author && PLACE_RE.test(next.text)) {
          addLines(v.lines, lines(next.text, next.date).filter((l) => PLACE_RE.test(l)));
        }
        equipment.set(e.key, v);
      }
    }

    // 단지 상식: 알아 둘 만한 설명
    const lower = t.toLowerCase();
    const hits = KNOW.filter((k) => lower.includes(k.toLowerCase())).length;
    if (t.length >= 50 && hits >= 2 && !QUESTION_RE.test(t.slice(-15))) {
      push({ kind: "wiki", title: title(t, date), body: joinLines(lines(t, date)), date }, t);
    }

    // 약속(기한)
    const p = PROMISE_RE.exec(t);
    if (p) {
      const [y] = date.split("-").map(Number);
      const mm = Number(p[1]);
      const yy = mm < Number(date.slice(5, 7)) - 6 ? y + 1 : y;
      push({ kind: "todo", title: title(t, date, 50), body: joinLines(lines(t, date, { max: 4 })), date, due: `${yy}-${pad(mm)}-${pad(p[2])}` }, t);
    }

    // 답 없는 질문: 사흘 안에 다른 사람 말이 없음
    if (t.length >= 12 && t.length < 300 && QUESTION_RE.test(t)) {
      const limit = new Date(`${date}T${msg.time}:00+09:00`).getTime() + 3 * 864e5;
      const answered = messages.slice(i + 1).some((n) => {
        const at = new Date(`${n.date}T${n.time}:00+09:00`).getTime();
        return at <= limit && n.author !== msg.author && !isMedia(n.text);
      });
      if (!answered) {
        const task = questionToTask(maskText(t, names).text, date);
        push({ kind: "todo", title: task, body: `${dayLabel(date)} 문의, 답 없음`, date }, t);
      }
    }
  });

  for (const [head, p] of polls) {
    const range = p.close && p.close !== p.open ? `${dayLabel(p.open)}~${dayLabel(p.close)}` : dayLabel(p.open);
    push({
      kind: "decision",
      title: title(head, p.open, 60) || head,
      body: `투표 ${range}\n결과(찬성·반대 수) 기록 없음`,
      date: p.open,
    });
  }
  for (const [name, date] of files) {
    push({ kind: "doc", title: name.replace(/\.(pdf|xlsx?|docx?|hwp|dwg|zip|pptx?)$/i, ""), body: `${monthLabel(date)} 공유된 자료 · 파일 형식 ${name.split(".").at(-1)?.toUpperCase() ?? ""}\n보관처 확인 필요`, date });
  }
  for (const [name, v] of vendors) {
    const amt = v.amounts.length ? `관련 금액: ${[...new Set(v.amounts)].slice(0, 4).map((a) => a.toLocaleString("ko-KR") + "원").join(", ")}` : "";
    const body = joinLines(amt && !v.lines.some((l) => /원/.test(l)) ? [...v.lines, amt] : v.lines);
    push({ kind: "vendor", title: name, body: body || amt, date: v.date });
  }
  for (const [name, v] of equipment) {
    push({ kind: "equipment", title: name, body: joinLines(v.lines), date: v.date });
  }

  const order = CANDIDATE_KINDS.map((k) => k.value);
  return out.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || b.date.localeCompare(a.date));
}

export function importChat(raw: string): ImportResult {
  const { messages, skipped } = parseKakao(raw);
  const people = new Set(messages.map((m) => m.author)).size;
  return {
    stats: { messages: messages.length, people, from: messages[0]?.date ?? "", to: messages.at(-1)?.date ?? "", skipped },
    candidates: extractCandidates(messages),
  };
}
