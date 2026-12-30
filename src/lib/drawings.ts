// 우리 집 도면 보관함: 브라우저와 서버가 함께 쓰는 규칙 (DB·React 없음)

export const DRAWING_KINDS = [
  { value: "set", label: "전체 도면집" },
  { value: "plan", label: "평면도" },
  { value: "site", label: "배치도·대지" },
  { value: "elevation", label: "입면도·단면도" },
  { value: "electric", label: "전기·통신" },
  { value: "plumbing", label: "수도·난방 배관" },
  { value: "structure", label: "구조·기초" },
  { value: "garden", label: "조경" },
  { value: "etc", label: "기타" },
] as const;

export const DRAWING_STAGES = [
  { value: "permit", label: "허가 도면" },
  { value: "built", label: "준공 도면" },
  { value: "changed", label: "공사 뒤 바뀐 도면" },
] as const;

const MB = 1024 * 1024;
export const MAX_DRAWING = 30 * MB;
export const MAX_HOME_DRAWINGS = 100 * MB;
/** Vercel 함수는 요청 본문을 4.5MB까지만 받아서, 파일을 이만큼씩 나눠 올려요. */
export const PART_SIZE = 3 * MB;

const TYPES: Record<string, { mime: string; view: "pdf" | "image" | "dwg" | null }> = {
  pdf: { mime: "application/pdf", view: "pdf" },
  jpg: { mime: "image/jpeg", view: "image" },
  jpeg: { mime: "image/jpeg", view: "image" },
  png: { mime: "image/png", view: "image" },
  webp: { mime: "image/webp", view: "image" },
  dwg: { mime: "application/octet-stream", view: "dwg" },
  dxf: { mime: "application/octet-stream", view: null },
};
export const ACCEPT = Object.keys(TYPES).map((e) => `.${e}`).join(",");

export function extOf(fileName: string) {
  return /\.([a-z0-9]+)$/i.exec(fileName.trim())?.[1].toLowerCase() ?? "";
}

/** 파일 형식은 이름의 확장자로만 정해요. 모르는 형식이면 undefined. */
export function typeOf(fileName: string) {
  const ext = extOf(fileName);
  return Object.hasOwn(TYPES, ext) ? TYPES[ext] : undefined;
}

/** 올릴 수 없으면 그 이유, 괜찮으면 null */
export function fileProblem(fileName: string, size: number): string | null {
  if (!typeOf(fileName)) return "PDF, 사진(JPG·PNG·WEBP), CAD(DWG·DXF) 파일만 올릴 수 있어요.";
  if (!Number.isInteger(size) || size <= 0) return "빈 파일이에요.";
  if (size > MAX_DRAWING) return `파일 하나는 ${sizeLabel(MAX_DRAWING)}까지 올릴 수 있어요.`;
  return null;
}

export const partCount = (size: number) => Math.ceil(size / PART_SIZE);
/** 잠근 이름·메모(base64)의 최대 길이 */
export const MAX_INFO = 20_000;
/** 조각 하나를 잠그면 늘어나는 크기: 앞에 붙는 난수 12 + 뒤에 붙는 확인값 16 */
export const LOCK_OVERHEAD = 28;
/** n번째(0부터) 조각의 크기 (잠그기 전) */
export const partBytes = (size: number, n: number) => Math.min(PART_SIZE, size - n * PART_SIZE);

/** 파일 첫머리가 확장자와 맞는지. DXF는 정해진 첫머리가 없어 그대로 통과해요. */
export function headMatches(fileName: string, head: Uint8Array) {
  const text = String.fromCharCode(...head.subarray(0, 1024));
  switch (extOf(fileName)) {
    case "pdf":
      return text.includes("%PDF-");
    case "jpg":
    case "jpeg":
      return text.startsWith("\xff\xd8\xff");
    case "png":
      return text.startsWith("\x89PNG\r\n\x1a\n");
    case "webp":
      return text.startsWith("RIFF") && text.slice(8, 12) === "WEBP";
    case "dwg":
      return text.startsWith("AC");
    case "dxf":
      return true;
    default:
      return false;
  }
}

// '1층 전기 평면도'처럼 둘 다 걸리면 앞에 있는 것이 이겨요.
const KIND_WORDS: [string, RegExp][] = [
  ["set", /도면집|전체|일체|실시\s?설계|준공\s?도서|설계\s?도서/],
  ["electric", /전기|통신|조명|콘센트|스위치|분전|배전|CCTV/i],
  ["plumbing", /설비|배관|수도|급수|급탕|배수|오수|하수|우수|위생|난방|보일러|정화조|가스/],
  ["garden", /조경|정원|식재|마당/],
  ["structure", /구조|기초|골조|배근/],
  ["site", /배치|대지|지적|측량/],
  ["elevation", /입면|단면/],
  ["plan", /평면|\d\s?층|지하|다락/],
  ["set", /준공|허가|설계/],
];

/** 파일 이름에서 도면 이름·종류·시기를 미리 채워요. 맥에서 온 파일 이름은 자모가 풀려 있어 먼저 합쳐요. */
export function guessFromName(fileName: string) {
  const name = fileName.normalize("NFC");
  const title = name.replace(/\.[a-z0-9]+$/i, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "도면";
  return {
    title,
    kind: KIND_WORDS.find(([, re]) => re.test(title))?.[0] ?? "etc",
    stage: /준공/.test(title) ? "built" : /허가/.test(title) ? "permit" : null,
  };
}

export const kindOr = (v: unknown) => DRAWING_KINDS.find((k) => k.value === v)?.value ?? "etc";
export const stageOr = (v: unknown) => DRAWING_STAGES.find((s) => s.value === v)?.value ?? null;

export function sizeLabel(bytes: number) {
  if (bytes < MB) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  const mb = bytes / MB;
  return `${mb < 10 ? Number(mb.toFixed(1)) : Math.round(mb)}MB`;
}

/** 서버에는 잠근 채로만 저장되는 내용 */
export type DrawingInfo = { title: string; kind: string; stage: string | null; memo: string | null; fileName: string };
/** 목록에서 서버가 주는 것 */
export type LockedDrawing = { id: string; size: number; info: string; createdAt: string };
