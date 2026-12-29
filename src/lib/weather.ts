import "server-only";

export type Weather = {
  source: "kma" | "open-meteo";
  temp: number | null;
  sky: string;
  todayMin: number | null;
  todayMax: number | null;
  tomorrowMin: number | null;
  rainTomorrowMm: number | null;
  windMax: number | null;
  /** 내일 하루의 가장 센 바람 (전날 저녁 알림용) */
  windTomorrow: number | null;
  alerts: { level: "warn" | "info"; text: string }[];
};

// 기상청 격자 변환 (Lambert Conformal Conic, 기상청 공개 소스 기준)
function toGrid(lat: number, lng: number) {
  const RE = 6371.00877, GRID = 5.0, SLAT1 = 30.0, SLAT2 = 60.0, OLON = 126.0, OLAT = 38.0, XO = 43, YO = 136;
  const D = Math.PI / 180;
  const re = RE / GRID;
  const slat1 = SLAT1 * D, slat2 = SLAT2 * D, olon = OLON * D, olat = OLAT * D;
  let sn = Math.tan(Math.PI * 0.25 + slat2 * 0.5) / Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sn = Math.log(Math.cos(slat1) / Math.cos(slat2)) / Math.log(sn);
  let sf = Math.tan(Math.PI * 0.25 + slat1 * 0.5);
  sf = (Math.pow(sf, sn) * Math.cos(slat1)) / sn;
  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5);
  ro = (re * sf) / Math.pow(ro, sn);
  let ra = Math.tan(Math.PI * 0.25 + lat * D * 0.5);
  ra = (re * sf) / Math.pow(ra, sn);
  let theta = lng * D - olon;
  if (theta > Math.PI) theta -= 2 * Math.PI;
  if (theta < -Math.PI) theta += 2 * Math.PI;
  theta *= sn;
  return { nx: Math.floor(ra * Math.sin(theta) + XO + 0.5), ny: Math.floor(ro - ra * Math.cos(theta) + YO + 0.5) };
}

function kstParts(d = new Date()) {
  const t = new Date(d.getTime() + 9 * 3600e3);
  const p = (n: number) => String(n).padStart(2, "0");
  return { date: `${t.getUTCFullYear()}${p(t.getUTCMonth() + 1)}${p(t.getUTCDate())}`, hour: t.getUTCHours(), min: t.getUTCMinutes() };
}

type Cache = Pick<RequestInit, "cache" | "next">;

async function fromKma(lat: number, lng: number, key: string, cache: Cache): Promise<Weather | null> {
  const { nx, ny } = toGrid(lat, lng);
  // 단기예보 발표: 02,05,08,11,14,17,20,23시 (+10분 후 제공)
  const now = new Date();
  const parts = kstParts(now);
  const { hour, min } = parts;
  let { date } = parts;
  const slots = [2, 5, 8, 11, 14, 17, 20, 23];
  let base = slots.filter((h) => h < hour || (h === hour && min >= 15)).pop();
  if (base === undefined) {
    ({ date } = kstParts(new Date(now.getTime() - 864e5)));
    base = 23;
  }
  const url = new URL("https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst");
  url.search = new URLSearchParams({
    serviceKey: key, pageNo: "1", numOfRows: "1000", dataType: "JSON",
    base_date: date, base_time: String(base).padStart(2, "0") + "00", nx: String(nx), ny: String(ny),
  }).toString();
  const r = await fetch(url, { ...cache, signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  const j = await r.json();
  const items: { category: string; fcstDate: string; fcstTime: string; fcstValue: string }[] = j?.response?.body?.items?.item ?? [];
  if (!items.length) return null;
  const today = kstParts().date;
  const tomorrow = kstParts(new Date(Date.now() + 864e5)).date;
  const pick = (cat: string, d: string) => items.filter((i) => i.category === cat && i.fcstDate === d).map((i) => i.fcstValue);
  const num = (v?: string) => (v == null || isNaN(Number(v)) ? null : Number(v));
  const first = items.find((i) => i.category === "TMP");
  const skyCode = items.find((i) => i.category === "SKY")?.fcstValue;
  const pty = items.find((i) => i.category === "PTY")?.fcstValue;
  const sky = pty && pty !== "0" ? ({ "1": "비", "2": "비/눈", "3": "눈", "4": "소나기" } as Record<string, string>)[pty] ?? "비" : ({ "1": "맑음", "3": "구름많음", "4": "흐림" } as Record<string, string>)[skyCode ?? ""] ?? "";
  const tmps = (d: string) => pick("TMP", d).map(Number);
  const pcpTomorrow = pick("PCP", tomorrow).map((v) => (v.includes("mm") ? parseFloat(v) : v === "강수없음" ? 0 : 1)).reduce((a, b) => a + b, 0);
  const w: Weather = {
    source: "kma",
    temp: num(first?.fcstValue),
    sky,
    todayMin: num(pick("TMN", today)[0]) ?? (tmps(today).length ? Math.min(...tmps(today)) : null),
    todayMax: num(pick("TMX", today)[0]) ?? (tmps(today).length ? Math.max(...tmps(today)) : null),
    tomorrowMin: num(pick("TMN", tomorrow)[0]) ?? (tmps(tomorrow).length ? Math.min(...tmps(tomorrow)) : null),
    rainTomorrowMm: pcpTomorrow,
    windMax: Math.max(0, ...items.filter((i) => i.category === "WSD").map((i) => Number(i.fcstValue))),
    windTomorrow: Math.max(0, ...pick("WSD", tomorrow).map(Number)),
    alerts: [],
  };
  return withAlerts(w);
}

async function fromOpenMeteo(lat: number, lng: number, cache: Cache): Promise<Weather | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&daily=temperature_2m_min,temperature_2m_max,precipitation_sum,wind_speed_10m_max&wind_speed_unit=ms&timezone=Asia%2FSeoul&forecast_days=2`;
  const r = await fetch(url, { ...cache, signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  const j = await r.json();
  const code: number = j.current?.weather_code ?? 0;
  const sky = code === 0 ? "맑음" : code <= 3 ? "구름" : code <= 48 ? "안개" : code <= 67 ? "비" : code <= 77 ? "눈" : code <= 82 ? "소나기" : code <= 86 ? "눈" : "뇌우";
  return withAlerts({
    source: "open-meteo",
    temp: j.current?.temperature_2m ?? null,
    sky,
    todayMin: j.daily?.temperature_2m_min?.[0] ?? null,
    todayMax: j.daily?.temperature_2m_max?.[0] ?? null,
    tomorrowMin: j.daily?.temperature_2m_min?.[1] ?? null,
    rainTomorrowMm: j.daily?.precipitation_sum?.[1] ?? null,
    windMax: Math.max(j.daily?.wind_speed_10m_max?.[0] ?? 0, j.daily?.wind_speed_10m_max?.[1] ?? 0),
    windTomorrow: j.daily?.wind_speed_10m_max?.[1] ?? null,
    alerts: [],
  });
}

function withAlerts(w: Weather): Weather {
  const minNext = Math.min(w.todayMin ?? 99, w.tomorrowMin ?? 99);
  if (minNext <= -10) w.alerts.push({ level: "warn", text: `영하 ${Math.abs(Math.round(minNext))}도까지 내려가요. 실내 수도를 조금 틀어 두고 계량기함 보온을 확인하세요.` });
  else if (minNext <= -7) w.alerts.push({ level: "warn", text: `영하 7도 아래로 내려가요. 오늘 저녁 외부 수도 물빼기를 해 두세요.` });
  else if (minNext <= 0) w.alerts.push({ level: "info", text: "영하권이에요. 외부 수도와 노출 배관 보온을 확인하세요." });
  if ((w.rainTomorrowMm ?? 0) >= 30) w.alerts.push({ level: "warn", text: "내일 비가 많이 와요. 마당 배수구와 우수관 막힘을 확인하세요." });
  if ((w.windMax ?? 0) >= 14) w.alerts.push({ level: "warn", text: "바람이 강해요. 화분·파라솔 등 날릴 물건을 고정하세요." });
  return w;
}

/** fresh: 저장해 둔 예보를 쓰지 않고 새로 물어요 (정해진 시각에 보내는 알림용) */
export async function getWeather(lat: number | null, lng: number | null, { fresh = false } = {}): Promise<Weather | null> {
  if (lat == null || lng == null) return null;
  const cache: Cache = fresh ? { cache: "no-store" } : { next: { revalidate: 1800 } };
  const key = process.env.KMA_SERVICE_KEY;
  if (key) {
    // 기상청이 늦거나 오류를 내면 Open-Meteo로 넘어갑니다
    const w = await fromKma(lat, lng, key, cache).catch(() => null);
    if (w) return w;
  }
  return fromOpenMeteo(lat, lng, cache).catch(() => null);
}
