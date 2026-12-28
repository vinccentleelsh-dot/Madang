import "server-only";

/**
 * 마당 서비스 운영자 (단지 운영진과 다릅니다). 새 단지 신청을 확인하는 사람입니다.
 * OPERATOR_IDS에 /operator 화면에 나오는 운영자 번호를 넣습니다. 여러 명이면 쉼표로 나눕니다.
 * 이메일은 가입 때 확인하지 않아 남의 주소로 가입할 수 있으므로 쓰지 않습니다.
 */
/**
 * 새 단지를 열기 전에 운영자 승인을 받을지. 지금은 꺼 두어 등록하면 바로 열립니다.
 * COMPLEX_APPROVAL=on으로 켜면 그 뒤에 들어온 신청부터 /operator에서 승인합니다.
 */
export const needsApproval = () => process.env.COMPLEX_APPROVAL === "on";

export const operatorIds = () =>
  (process.env.OPERATOR_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export const isOperator = (userId: string) => operatorIds().includes(userId);
