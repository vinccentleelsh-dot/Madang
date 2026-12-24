import "server-only";
import { blockOf, readBuildings, type Building } from "./parcels";

/**
 * 건축물대장 표제부 조회 (공공데이터포털 '국토교통부_건축HUB_건축물대장정보 서비스').
 * 키는 계정마다 하나라, 같은 계정에서 활용신청을 했다면 기상청 키를 그대로 씁니다.
 * 소유자 정보는 이 API에 없고, 받은 값도 도로명·용도만 씁니다.
 */
const URL_ = "https://apis.data.go.kr/1613000/BldRgstHubService/getBrTitleInfo";
const ROWS = 100;
const MAX_PAGES = 10;
export const MAX_BLOCKS = 80;

export type RegisterFailure = "off" | "apply" | "limit" | "down";
export class RegisterError extends Error {
  constructor(public reason: RegisterFailure) {
    super(reason);
  }
}

const serviceKey = () => process.env.BUILDING_SERVICE_KEY || process.env.KMA_SERVICE_KEY;

type Page = { items: Record<string, unknown>[]; total: number };

/** 첫 연결이 가끔 끊겨서(실서비스에서 6번에 1~2번), 응답이 없을 때만 두 번 더 해 봅니다 */
async function getPage(key: string, block: string, page: number): Promise<Page> {
  for (let left = 2; ; left--) {
    try {
      return await requestPage(key, block, page);
    } catch (e) {
      if (!left || !(e instanceof RegisterError) || e.reason !== "down") throw e;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
}

async function requestPage(key: string, block: string, page: number): Promise<Page> {
  const url = new URL(URL_);
  url.search = new URLSearchParams({
    serviceKey: key, _type: "json", numOfRows: String(ROWS), pageNo: String(page),
    sigunguCd: block.slice(0, 5), bjdongCd: block.slice(5, 10), platGbCd: block[10] === "2" ? "1" : "0", bun: block.slice(11, 15),
  }).toString();
  let text = "";
  let status = 0;
  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    status = r.status;
    text = await r.text();
  } catch {
    throw new RegisterError("down");
  }
  // 신청 전이거나 한도를 넘으면 JSON이 아닌 XML·글자로 답합니다
  if (/LIMITED_NUMBER|QUOTA|TRAFFIC/i.test(text) || status === 429) throw new RegisterError("limit");
  if (status === 401 || status === 403 || /ACCESS.?DENIED|NOT.?REGISTERED|Forbidden|Unauthorized/i.test(text)) throw new RegisterError("apply");
  try {
    const { header, body } = JSON.parse(text).response;
    if (header.resultCode !== "00") throw new Error(header.resultCode);
    const item = body.items?.item ?? [];
    return { items: Array.isArray(item) ? item : [item], total: Number(body.totalCount ?? 0) };
  } catch {
    throw new RegisterError("down");
  }
}

async function getBlock(key: string, block: string): Promise<Record<string, unknown>[]> {
  const first = await getPage(key, block, 1);
  const pages = Math.min(MAX_PAGES, Math.ceil(first.total / ROWS));
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => getPage(key, block, i + 2)));
  return [first, ...rest].flatMap((p) => p.items);
}

/** 필지 고유번호들에 있는 건물. 본번마다 한 번씩만 부릅니다. */
export async function lookupBuildings(pnus: string[]): Promise<Map<string, Building>> {
  const key = serviceKey();
  if (!key) throw new RegisterError("off");
  const blocks = [...new Set(pnus.map(blockOf))].slice(0, MAX_BLOCKS);
  const items: Record<string, unknown>[] = [];
  for (let i = 0; i < blocks.length; i += 8) items.push(...(await Promise.all(blocks.slice(i, i + 8).map((b) => getBlock(key, b)))).flat());
  const wanted = new Set(pnus);
  return new Map([...readBuildings(items)].filter(([pnu]) => wanted.has(pnu)));
}

/** 배포 확인용: 누구나 아는 큰 건물이 있는 땅(강남구 역삼동 737)으로 연결만 봅니다 */
export async function registerStatus(): Promise<{ status: "ok" | RegisterFailure; rows?: number }> {
  try {
    const key = serviceKey();
    if (!key) return { status: "off" };
    return { status: "ok", rows: (await getPage(key, "116801010010737", 1)).total };
  } catch (e) {
    return { status: e instanceof RegisterError ? e.reason : "down" };
  }
}
