import { readParcels, type Parcel } from "./parcels";

/**
 * 브이월드(국토교통부) 연속지적도를 브라우저에서 바로 불러옵니다.
 * - 브이월드는 해외 서버의 요청을 막는 것으로 알려져 있어(함수가 싱가포르에 있음) 서버를 거치지 않습니다.
 * - CORS를 열어 주지 않아 JSONP로 부릅니다. 키는 브이월드에 등록한 서비스 주소에서만 동작합니다.
 */
export class VworldError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

type Reply = {
  response?: {
    status?: string;
    error?: { code?: string };
    page?: { total?: string | number };
    result?: { featureCollection?: { features?: unknown } };
  };
};

let seq = 0;

function jsonp(url: URL, ms = 12_000): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const name = `madangVworld${Date.now()}_${seq++}`;
    const slot = window as unknown as Record<string, unknown>;
    const script = document.createElement("script");
    const done = (act: () => void) => {
      clearTimeout(timer);
      script.remove();
      // 늦게 온 답이 없는 함수를 불러 오류를 내지 않게 빈 함수로 남겨 둡니다
      slot[name] = () => {};
      act();
    };
    const timer = setTimeout(() => done(() => reject(new VworldError("TIMEOUT"))), ms);
    slot[name] = (r: Reply) => done(() => resolve(r));
    script.onerror = () => done(() => reject(new VworldError("NETWORK")));
    url.searchParams.set("callback", name);
    script.src = url.toString();
    document.head.append(script);
  });
}

async function getFeature(key: string, filter: Record<string, string>, maxPages: number): Promise<Parcel[]> {
  const out: Parcel[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = new URL("https://api.vworld.kr/req/data");
    url.search = new URLSearchParams({
      service: "data", version: "2.0", request: "GetFeature", data: "LP_PA_CBND_BUBUN", format: "json",
      crs: "EPSG:4326", geometry: "true", attribute: "true", size: "1000", page: String(page), key, domain: location.origin, ...filter,
    }).toString();
    const { response } = await jsonp(url);
    if (response?.status === "NOT_FOUND") break;
    if (response?.status !== "OK") throw new VworldError(response?.error?.code ?? "UNKNOWN");
    out.push(...readParcels(response.result?.featureCollection?.features));
    if (page * 1000 >= Number(response.page?.total ?? 0)) break;
  }
  return out;
}

export async function parcelByPnu(key: string, pnu: string): Promise<Parcel | null> {
  return (await getFeature(key, { attrFilter: `pnu:=:${pnu}` }, 1))[0] ?? null;
}

/** 경도·위도 네모 안에 걸친 필지 모두 */
export function parcelsInBox(key: string, [x0, y0, x1, y1]: [number, number, number, number]): Promise<Parcel[]> {
  return getFeature(key, { geomFilter: `BOX(${[x0, y0, x1, y1].map((n) => n.toFixed(7)).join(",")})` }, 3);
}

export function vworldMessage(e: unknown): string {
  const code = e instanceof VworldError ? e.code : "UNKNOWN";
  if (/KEY/.test(code)) return `지도 키를 확인해야 해요. 서비스 운영자에게 알려 주세요. (${code})`;
  if (/LIMIT/.test(code)) return "오늘 지도를 불러올 수 있는 횟수를 다 썼어요. 내일 다시 해 주세요.";
  if (code === "NETWORK" || code === "TIMEOUT") return "국토교통부 지도에 연결하지 못했어요. 잠시 뒤 다시 해 주세요. 해외에서는 열리지 않을 수 있어요.";
  return `지도에서 땅 정보를 받지 못했어요. 잠시 뒤 다시 해 주세요. (${code})`;
}
