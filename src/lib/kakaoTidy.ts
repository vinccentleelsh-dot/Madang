/**
 * 대화 문장을 앱에 남길 '정리된 안내문'으로 바꿉니다.
 *
 * 인사·감사·호응·자기소개·이모티콘을 빼고, '오늘/내일' 같은 말은 실제 날짜로 바꾸고,
 * '~했습니다/~하겠습니다' 같은 말투는 '~함/~예정' 같은 메모체로 줄입니다.
 * 결과에 누가 언제 말했는지, 대화를 옮긴 흔적이 남지 않게 하는 것이 목표입니다.
 * 브라우저에서도 돌아가야 하므로 서버 전용 모듈을 import하지 마세요.
 */

// ── 한글 글자 다루기 ───────────────────────────────────────

const HANGUL_BASE = 0xac00;
const isSyllable = (c: string) => {
  const code = c.charCodeAt(0);
  return code >= HANGUL_BASE && code <= 0xd7a3;
};
/** 마지막 글자의 받침 번호 (0 = 받침 없음, -1 = 한글 아님) */
const jong = (c: string) => (isSyllable(c) ? (c.charCodeAt(0) - HANGUL_BASE) % 28 : -1);
const withJong = (c: string, j: number) => String.fromCharCode(c.charCodeAt(0) - jong(c) + j);
const J_RIEUL = 8;
const J_MIEUM = 16;
const J_BIEUP = 17;

/** 말줄기를 명사형으로: 하 → 함, 좋 → 좋음, 안나오 → 안나옴 */
function nominal(stem: string): string {
  if (!stem) return stem;
  const last = stem.at(-1)!;
  // ㅂ 불규칙: 어렵 → 어려움, 가깝 → 가까움
  if (/[렵쉽깝겁맙갑럽롭덥춥곱]$/.test(stem)) return stem.slice(0, -1) + withJong(last, 0) + "움";
  if (jong(last) === 0) return stem.slice(0, -1) + withJong(last, J_MIEUM);
  if (jong(last) > 0 && last !== "했") return stem + "음";
  return stem;
}

/** 말줄기에 미래형: 하 → 할 예정, 받 → 받을 예정 */
function future(stem: string): string {
  if (!stem) return "예정";
  const last = stem.at(-1)!;
  if (jong(last) === 0) return `${stem.slice(0, -1)}${withJong(last, J_RIEUL)} 예정`;
  return `${stem}을 예정`;
}

/** 과거형 말줄기를 현재 명사형으로: 했 → 함, 되었/됐 → 됨, 받았 → 받음 */
function pastNominal(stem: string): string {
  if (/했$/.test(stem)) return stem.slice(0, -1) + "함";
  if (/(되었|됐)$/.test(stem)) return stem.replace(/(되었|됐)$/, "됨");
  if (/하였$/.test(stem)) return stem.slice(0, -2) + "함";
  if (/[았었였]$/.test(stem) && stem.length > 1) return nominal(stem.slice(0, -1));
  return nominal(stem);
}

// ── 날짜 ───────────────────────────────────────────────────

const DAY = 864e5;
const WEEKDAYS = "일월화수목금토";
const md = (d: Date) => `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;

/** '오늘/금일/내일/어제/이번주 토요일' 같은 말을 실제 날짜(월·일)로 바꿉니다. */
export function resolveDates(text: string, base: string): string {
  const b = new Date(`${base}T00:00:00Z`);
  if (Number.isNaN(b.getTime())) return text;
  const at = (n: number) => md(new Date(b.getTime() + n * DAY));
  const weekday = (which: number, wd: string) => {
    const dow = b.getUTCDay(); // 0 = 일
    const monday = b.getTime() - ((dow + 6) % 7) * DAY;
    const idx = (WEEKDAYS.indexOf(wd) + 6) % 7; // 월 = 0
    return md(new Date(monday + (which * 7 + idx) * DAY));
  };
  return text
    .replace(/(이번\s?주|이번주|금주)\s?([월화수목금토일])요일/g, (_, __, wd) => weekday(0, wd))
    .replace(/(다음\s?주|담주|차주)\s?([월화수목금토일])요일/g, (_, __, wd) => weekday(1, wd))
    .replace(/(오늘|금일|당일)(?![가-힣]*업체)/g, at(0))
    .replace(/(?<![(가-힣])(내일|명일)(?!\s?(이란|란|이라는|이라고|업체|측|\)))/g, at(1))
    .replace(/(어제|작일)/g, at(-1))
    .replace(/모레/g, at(2))
    .replace(/(\d{1,2})월 (\d{1,2})일\s+\1월\s?\2일/g, "$1월 $2일");
}

// ── 문장 다듬기 ────────────────────────────────────────────

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]️?|️/gu;
const KAKAO_EMOTICON = /\((안녕|음악감상|하트|최고|굿|박수|감사|윙크|부끄|하하|웃음|꺄|축하|브이|미소|땀|헉|씨익|최고야)\)/g;
const LAUGH = /\^+[;^]*|[ㅎㅋㅜㅠ]{1,}|~+(?!\s?\d)|♡|♥|❤/g;
const FILE_HASH = /[0-9a-f]{20,}\.\w{2,4}/g;
const ASIDE = /\([^)]*(연락|부탁|문의|말씀|죄송|양해)[^)]*\)/g;
const CHAT_META = /(카톡|단톡|대화방|톡방|채팅|톡게시판|댓글|답장|초대|저에게|저한테|제게)/;
const BANK = /계좌[^\n]{0,15}(카카오|국민|신한|농협|우리|하나|기업|새마을|우체국|신협|수협)|(카카오뱅크|국민은행|신한은행|농협)/;
const MASKED_NAME = /○○○\s?(선생님|교수님|사모님|총무님|대표님|회장님|조합장님|사장님|어르신|아버님|어머님|님|씨)?\s?(께서|께|이|가|은|는|을|를|과|와|의|도)?\s?/g;

const CHATTER: RegExp[] = [
  /^(안녕하세요|안녕하십니까|좋은 (아침|하루|저녁|주말)|즐거운|행복한|새해|메리|반갑습니다)/,
  /^\d*\s?(번지|길\s?\d+)?\s?[가-힣\s]{0,12}(번지|네|집|대표|총무|회장)\s?(입니다|이에요|예요)$/,
  /^[가-힣\s]{0,10}(올림|드림|일동)$/,
  /^(\d{4}년\s?)?\d{1,2}월\s?\d{1,2}일$/,
  /^(이모티콘|사진|동영상|삭제된 메시지)$/,
  /^[\d\s번지길-]*[가-힣]{0,8}(네|님들|여러분|번지|가족)$/,
  /○○○\s?(선생님|님|씨)?\s?(입니다|이에요|예요)$/,
  /(번지|길\s?\d+)에 (살고|사는)/,
  /^(오랜만에|오랫만에)\s?인사/,
  /^(몇\s?가지\s?)?(공지|안내)\s?(사항)?\s?(있음|있습니다)$/,
  /^아래는|개념도$/,
  /많은 (참여|참석)[^.]{0,10}(부탁|바랍)/,
];
// 숫자가 없을 때만 버리는 말 (숫자가 있으면 정보가 섞였을 수 있어 남깁니다)
const SOFT_CHATTER: RegExp[] = [
  /(감사|고맙|수고|고생|죄송|양해|송구|사과드|환영|축하|화이팅|파이팅|응원|애써|노고|잘 부탁)/,
  /(날씨|무더위|더위|추위|건강|평안|행복|복 많이|기원|바랍니다만|바라겠|조심하|보내시길|되십시[요오]|불금|좋은 하루)/,
  /(많은 (참여|참석|관심|협조|의견)|참여 부탁|참석 부탁|투표 부탁|협조 부탁|의견 (있으시면|주시면|부탁)|말씀 (부탁|해\s?주|주)|답장 부탁|연락 (부탁|주시면|주세요|드리겠)|참고 (바랍니다|하세요|하시기|해 주세요)|이상입니다|양지|여러분|안내\s?(말씀\s?)?드립니다$)/,
];
const LEAD = /^(다름이 아니(라|오라)|그리고|또한|아울러|참고로|일단|혹시|우선|추가로|그래서|다만|그럼|그러면|아|네|넵|음|자)[,\s]+/;

const ENDINGS: [RegExp, string | ((...m: string[]) => string)][] = [
  // 부탁·요청
  [/\s?주시면\s?좋(을|겠)\s?(것|거)?\s?같(아요|습니다)$/, " 줄 것"],
  [/\s?주시(기|길|면)\s?(바랍니다|부탁드립니다|감사하겠습니다|좋겠습니다)$/, " 줄 것"],
  [/\s?(해\s?)?주세요$/, (_, h) => (h ? " 해 줄 것" : " 줄 것")],
  [/(하시기|하시길)\s?바랍니다$/, "할 것"],
  [/하세요$/, "할 것"],
  [/\s?부탁(드립니다|드려요|합니다)$/, " 요청"],
  [/\s?바랍니다$/, ""],
  // 추측
  [/\s?(것|거)\s?같(습니다|아요|네요)$/, " 것으로 보임"],
  [/\s?듯\s?(합니다|해요|하네요)$/, " 것으로 보임"],
  // 앞으로 할 일
  [/\s하(도록|고자|려고|려)\s?(하겠습니다|합니다|해요|할게요)$/, " 예정"],
  [/하(도록|고자|려고|려)\s?(하겠습니다|합니다|해요|할게요)$/, "할 예정"],
  [/\s?(할려고|하려고)\s?(합니다|해요)$/, " 예정"],
  [/\s?(드리겠습니다|드릴게요|드릴 예정입니다|드리도록 하겠습니다)$/, " 예정"],
  [/\s?할\s?예정(입니다|이에요|이구요)$/, " 예정"],
  [/\s?예정(입니다|이에요|이구요|이며)$/, " 예정"],
  [/([가-힣]+)겠(습니다|어요)$/, (_, s) => future(s)],
  [/([가-힣]+)ㄹ?게요$/, (_, s) => future(s)],
  [/\s?(해\s?)?드(립니다|려요)$/, ""],
  [/하였(습니다|어요|구요)$/, "함"],
  [/(이었|였)(습니다|어요|구요)$/, ""],
  [/([가-힣]+)다고(\s?(함|합니다|하네요|하더라구요|해요|하십니다))?$/, (_, s) => {
    const last = s.at(-1)!;
    return jong(last) === 4 ? nominal(s.slice(0, -1) + withJong(last, 0)) : nominal(s);
  }],
  [/([가-힣]+)네요$/, (_, s) => (/(했|었|았|였|됐)$/.test(s) ? pastNominal(s) : nominal(s))],
  // 지난 일
  [/([가-힣]+)(습니다|어요|구요|고요)$/, (_, s) => (/(했|었|았|였|됐)$/.test(s) ? pastNominal(s) : nominal(s))],
  // 단정
  [/보입니다$/, "보임"],
  [/(?<!보)\s?(입니다|이에요|예요|이구요|이고요)$/, ""],
  [/해요$/, "함"],
  [/돼요$/, "됨"],
  [/([가-힣]+)는데$/, (_, s) => nominal(s)],
];

/** '갑니다/합니다/됩니다'처럼 받침 ㅂ이 들어간 끝을 '감/함/됨'으로 */
function bieupEnding(s: string): string {
  const m = /([가-힣]+)니다$/.exec(s);
  if (!m) return s;
  const stem = m[1];
  const last = stem.at(-1)!;
  if (jong(last) !== J_BIEUP) return s;
  const plain = stem.slice(0, -1) + withJong(last, 0);
  return s.slice(0, m.index) + nominal(plain);
}

const ACTS = "완료|진행|시작|송금|구매|설치|철거|수리|공유|납부|확인|정리|마무리|지출|변경|계약|작업|보관|접수|문의|요청|반납|이체|통화|연락|공지|시공|발주|점검|교체|청소|제거|연기";
const finish = (s: string) =>
  s
    .replace(/\s{2,}/g, " ")
    .replace(/(?<![에로게못안잘야])\s(함|됨)$/, "")
    .replace(new RegExp(`(${ACTS})함$`), "$1")
    .replace(new RegExp(`(${ACTS})\\s?할 예정$`), "$1 예정")
    .trim();

function toMemo(sentence: string): string {
  let s = sentence.replace(/[.!。…\s]+$/, "");
  // 끝에 붙은 괄호 말은 떼어 따로 봅니다: '모임을 하겠습니다 (인원은 다시 알려드릴게요)'
  const tail = /\s?\(([^()]*)\)$/.exec(s);
  if (tail && /(요|니다)$/.test(s.slice(0, tail.index).trim())) {
    const main = toMemo(s.slice(0, tail.index));
    return /(요|니다|다)[.!]?$/.test(tail[1]) ? main : `${main} (${tail[1]})`;
  }
  for (const [re, rep] of ENDINGS) {
    if (re.test(s)) {
      s = typeof rep === "string" ? s.replace(re, rep) : s.replace(re, rep as (...m: string[]) => string);
      return finish(s);
    }
  }
  return finish(bieupEnding(s));
}

/** 한 문장을 다듬습니다. 남길 정보가 없으면 빈 문자열. */
export function tidySentence(raw: string, opts: { keepQuestions?: boolean } = {}): string {
  let s = raw
    .replace(EMOJI, "")
    .replace(KAKAO_EMOTICON, "")
    .replace(LAUGH, "")
    .replace(FILE_HASH, "")
    .replace(/\*+|:\)|;\)/g, "")
    .replace(/\s?(아래|위)\s?(표|사진|그림)와 같이,?\s?|\s?사진과 같이\s?/g, " ")
    .replace(/^\((.+)\)[.]?$/, "$1")
    .replace(ASIDE, "")
    .replace(/^[\s*■□▶▷●◆◇※\-•·>]+/, (m) => (/[■□▶▷◆◇※]/.test(m) ? m.trim() + " " : ""))
    .replace(/\s+/g, " ")
    .replace(/[.!。…,\s]+$/, "")
    .trim();
  if (CHATTER.some((re) => re.test(s))) return "";
  s = s.replace(MASKED_NAME, "").trim();
  for (let i = 0; i < 3; i++) s = s.replace(LEAD, "");
  if (CHAT_META.test(s) || BANK.test(s)) return "";
  s = s
    .replace(/하셨/g, "했")
    .replace(/되셨/g, "됐")
    .replace(/(계십니다|계세요|계시구요)$/, "있음")
    .replace(/\s?착오 없으시길( 바랍니다)?$/, " 착오 주의");
  s = s.replace(/(저희|저의)\s?(단지|마을|입주민|조합)/g, "$2").replace(/(^|\s)(저희가|저희|제가|저는|저도|저희는|저희도|저의)\s/g, "$1");
  if (!s || s.length < 4) return "";
  if (/\(계좌번호 가림\)|\(전화번호 가림\)|\(이메일 가림\)/.test(s)) return "";
  if (!opts.keepQuestions && /\?\s*$/.test(s)) return "";
  if (CHATTER.some((re) => re.test(s))) return "";
  const hasNumber = /\d/.test(s);
  if (!hasNumber && SOFT_CHATTER.some((re) => re.test(s))) return "";
  if (!hasNumber && s.length < 30 && /(네요|군요|죠|겠네요|좋아요|멋져요|멋지네요)[.!]*$/.test(s)) return "";
  s = s.replace(/[^\s]*●●●●[^\s]*/g, "운영진에게 문의");
  if (/\?\s*$/.test(s)) return s;
  return toMemo(s);
}

const splitSentences = (text: string) =>
  text
    .split(/\n+|(?<=[.!?。])\s+|(?<=[가-힣][.!?])(?=[가-힣])|(?<=(?:니다|어요|아요|해요|게요|구요|고요))\s+(?=[가-힣\d])/)
    .map((x) => x.trim())
    .filter(Boolean);

/** 여러 줄 글을 정리된 메모 줄로 바꿉니다. base = 글이 쓰인 날 (YYYY-MM-DD) */
export function tidyLines(text: string, base: string, opts: { keepQuestions?: boolean; max?: number } = {}): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of splitSentences(resolveDates(text.replace(/^톡게시판 '[^']+':\s*/, ""), base))) {
    const s = tidySentence(part, opts);
    const k = s.replace(/[\s\p{P}]/gu, "");
    if (!s || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (opts.max && out.length >= opts.max) break;
  }
  return out;
}

export const joinLines = (lines: string[]) => (lines.length <= 1 ? (lines[0] ?? "") : lines.map((l) => `- ${l}`).join("\n"));

export function tidyBody(text: string, base: string, opts: { keepQuestions?: boolean; max?: number } = {}): string {
  return joinLines(tidyLines(text, base, opts));
}

/** 목록에 보일 짧은 제목 */
export function tidyTitle(text: string, base: string, max = 40): string {
  const lines = tidyLines(text, base, { max: 3 });
  let t = (lines.find((l) => !/^[■□▶▷◆◇※]/.test(l) || l.length > 6) ?? lines[0] ?? "")
    .replace(/^[■□▶▷◆◇※]\s*/, "")
    .replace(/^(\d{4}년\s?)?\d{1,2}월\s?\d{1,2}일\s?(\([월화수목금토일]\))?\s?(오전|오후)?\s?(\d{1,2}시)?\s?(부터|까지|에|에는)?\s?/, "")
    .replace(/[,.:]\s*$/, "")
    .trim();
  if (t.length > max) {
    const cut = t.slice(0, max);
    const sp = cut.lastIndexOf(" ");
    t = (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[,\s]+$/, "") + "…";
  }
  return t;
}

/** 답이 없던 질문을 확인할 일로: '관리동 수도가 안나오는데. 이유를 아시는분이 계실까요?' → '관리동 수도가 안나옴. 원인 확인' */
export function questionToTask(text: string, base: string): string {
  const lines = tidyLines(text, base, { keepQuestions: true, max: 3 });
  const s = lines
    .join(" ")
    .replace(/(이유를|원인을)\s?아시는\s?분[^?]*\?/g, "원인 확인")
    .replace(/[가-힣\s]*아시는\s?분[^?]*\?/g, " 확인")
    .replace(/\s?(누구에게|누구한테|어디에|어디서|어디로)\s?(문의|연락|여쭤)[^?]*\?/g, " 문의처 확인")
    .replace(/(을|를)?\s?(빌릴|쓸|사용할)\s?수\s?(있나요|있을까요|있는지요)\?/g, " 대여 방법 확인")
    .replace(/\s?(가지고|갖고)\s?계신\s?분[^?]*\?/g, " 보유자 확인")
    .replace(/\s?(있을까요|있나요|계실까요|계신가요|되나요|인가요|일까요|건가요|할까요|될까요|아시나요|맞나요)\?/g, " 여부 확인")
    .replace(/\?/g, " 확인")
    .replace(/\s{2,}/g, " ")
    .trim();
  return s.length > 60 ? s.slice(0, 59) + "…" : s;
}

/** 'YYYY-MM-DD' → '2026년 5월' */
export const monthLabel = (d: string) => (d ? `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월` : "");
export const dayLabel = (d: string) => (d ? `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일` : "");
