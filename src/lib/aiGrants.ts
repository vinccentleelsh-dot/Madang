// 개인 AI에게 보여 줄 수 있는 것의 종류 (화면과 서버가 함께 씀)
export const GRANTS = [
  { value: "products", label: "제품·자재", hint: "이름, 모델, 산 날과 산 곳, 둔 곳, 메모", on: true },
  { value: "price", label: "산 가격", hint: "제품마다 적어 둔 금액", on: false },
  { value: "tasks", label: "할 일과 정원 식물", hint: "이번 달 할 일, 심은 식물, 우리 동네 날씨", on: true },
  { value: "history", label: "집 기록", hint: "수리와 공사 기록. 메모에 적은 비용과 연락처도 보여요", on: true },
  { value: "notices", label: "단지 공지", hint: "내가 볼 수 있는 공지. 공지에 적힌 연락처나 비밀번호도 보여요", on: true },
  { value: "write", label: "새로 기록하기", hint: "제품, 집 기록, 할 일을 더하고 할 일을 마쳐요. 지우거나 고치지는 못해요", on: true },
] as const;
export type Grant = (typeof GRANTS)[number]["value"];

/** 화면에서 고른 것 중 아는 종류만, 정해진 순서로 */
export const pickGrants = (values: readonly string[]): Grant[] => GRANTS.filter((g) => values.includes(g.value)).map((g) => g.value);

/** 볼 것이 하나는 있어야 합니다. 가격은 제품과 함께, 기록하기는 볼 수 있는 것에만 씁니다. */
export function grantError(g: Grant[]): string | null {
  if (!g.some((x) => x !== "price" && x !== "write")) return "AI가 볼 것을 하나 이상 골라 주세요";
  if (g.includes("price") && !g.includes("products")) return "산 가격은 제품·자재와 함께 골라 주세요";
  return null;
}
