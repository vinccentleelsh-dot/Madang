/**
 * 기사님용 집 정보를 카카오톡으로 보내기.
 * - 나에게 보내기: 카카오 로그인 동의(talk_message)를 거쳐 서버가 메시지 API를 부릅니다.
 * - 대화방 골라 보내기: 브라우저에서 카카오 JavaScript SDK가 대화방 선택 창을 엽니다.
 * 두 메시지의 글은 cardMessage로 같게 맞춥니다.
 */

export const TALK_MESSAGE_SCOPE = "talk_message";
export const MESSAGE_BUTTON = "집 정보 보기";

const MEMO_URL = "https://kapi.kakao.com/v2/api/talk/memo/default/send";
/** 카카오 텍스트 템플릿이 보여 주는 최대 글자 수 */
const MAX_TEXT = 200;

const clip = (s: string, max: number) => {
  const c = [...s];
  return c.length > max ? `${c.slice(0, max - 1).join("")}…` : s;
};

/** 전할 말(note)에는 대문 비밀번호가 있을 수 있어 메시지에 넣지 않습니다. 링크를 열어야 보입니다. */
export function cardMessage(o: { homeName: string; productNames: string[]; until: string }): string {
  const [first, second, ...rest] = o.productNames.map((n) => clip(n, 40));
  const items = [first, second].filter(Boolean).join(", ");
  return clip(
    [`${clip(o.homeName, 40)} 수리·점검용 정보`, items && (rest.length ? `${items} 외 ${rest.length}개` : items), `${o.until}까지 볼 수 있어요.`]
      .filter(Boolean)
      .join("\n"),
    MAX_TEXT,
  );
}

export function memoBody(text: string, url: string): URLSearchParams {
  return new URLSearchParams({
    template_object: JSON.stringify({
      object_type: "text",
      text,
      link: { web_url: url, mobile_web_url: url },
      button_title: MESSAGE_BUTTON,
    }),
  });
}

export type MemoResult = "sent" | "scope" | "failed";

/** 카카오 응답을 화면에서 쓰는 결과로 바꿉니다. code -402는 이용자가 메시지 전송에 동의하지 않은 경우입니다. */
export function memoResult(status: number, body: unknown): MemoResult {
  const b = (body ?? {}) as { result_code?: unknown; code?: unknown };
  if (status === 200 && Number(b.result_code) === 0 && b.result_code != null) return "sent";
  if (status === 403 && b.code === -402) return "scope";
  return "failed";
}

export async function sendMemo(accessToken: string, text: string, url: string): Promise<MemoResult> {
  const res = await fetch(MEMO_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: memoBody(text, url),
    cache: "no-store",
  });
  const raw = await res.text();
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {}
  const result = memoResult(res.status, body);
  if (result !== "sent") console.error(`[kakao] memo ${res.status}`, raw.slice(0, 300));
  return result;
}

/** 보내고 돌아온 화면의 안내 문구 (/my/card?kakao=...) */
export const MEMO_NOTICE: Record<string, { ok: boolean; text: string }> = {
  sent: { ok: true, text: "카카오톡으로 보냈어요. 카카오톡에서 ‘나와의 채팅’을 열어 보세요." },
  scope: { ok: false, text: "보내지 못했어요. 다시 눌러서 ‘카카오톡 메시지 전송’에 동의해 주세요." },
  cancel: { ok: false, text: "보내기를 취소했어요." },
  state: { ok: false, text: "시간이 지나 보내지 못했어요. 다시 눌러 주세요." },
  failed: { ok: false, text: "카카오톡으로 보내지 못했어요. 잠시 뒤 다시 해 주세요." },
};
