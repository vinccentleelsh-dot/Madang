/**
 * 화면에 보여 줄 짧은 오류 설명. 원인(cause)까지 따라가며 이름·코드·메시지만 남기고,
 * DB 주소와 쿼리에 넣은 값(params)은 지웁니다.
 */
export function errorText(error: unknown, depth = 0): string {
  if (depth > 3 || error == null) return "";
  if (typeof error !== "object") return String(error).slice(0, 300);
  const e = error as { name?: string; code?: string; message?: string; cause?: unknown };
  const message = String(e.message ?? "")
    .replace(/postgres(ql)?:\/\/\S+/g, "[url]")
    .replace(/\nparams:[\s\S]*$/, "")
    .slice(0, 400);
  const head = [e.name, e.code].filter(Boolean).join(" ");
  const line = head ? `${head}: ${message}` : message;
  const cause = errorText(e.cause, depth + 1);
  return cause ? `${line}\n← ${cause}` : line;
}
