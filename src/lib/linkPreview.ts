import "server-only";
import { lookup } from "node:dns/promises";

export type LinkInfo = {
  url: string;
  name: string | null;
  brand: string | null;
  model: string | null;
  price: number | null;
  imageUrl: string | null;
  shop: string | null;
  ok: boolean;
};

const SHOPS: [RegExp, string][] = [
  [/coupang\.com$/, "쿠팡"],
  [/smartstore\.naver\.com$|brand\.naver\.com$|shopping\.naver\.com$|naver\.me$/, "네이버 쇼핑"],
  [/11st\.co\.kr$/, "11번가"],
  [/gmarket\.co\.kr$/, "G마켓"],
  [/auction\.co\.kr$/, "옥션"],
  [/ohou\.se$/, "오늘의집"],
  [/ssg\.com$/, "SSG닷컴"],
  [/lotteon\.com$/, "롯데ON"],
  [/kurly\.com$/, "컬리"],
  [/ikea\.com$/, "이케아"],
  [/homeplus\.co\.kr$/, "홈플러스"],
  [/emart\.com$|emartmall\.com$/, "이마트"],
  [/aliexpress\.com$/, "알리익스프레스"],
  [/temu\.com$/, "테무"],
  [/tmon\.co\.kr$/, "티몬"],
  [/wemakeprice\.com$/, "위메프"],
  [/interpark\.com$/, "인터파크"],
  [/danawa\.com$/, "다나와"],
  [/amazon\.[a-z.]+$/, "아마존"],
];

export function shopFromUrl(u: string): string | null {
  try {
    const host = new URL(u).hostname.replace(/^www\.|^m\./, "");
    return SHOPS.find(([re]) => re.test(host))?.[1] ?? host;
  } catch {
    return null;
  }
}

function isPrivateHost(host: string) {
  return (
    host === "localhost" ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.includes(":") // IPv6 리터럴
  );
}

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();

function meta(html: string, key: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  if (!tag) return null;
  const c = tag.match(/content=["']([^"']*)["']/i)?.[1];
  return c ? decode(c) : null;
}

type LdProduct = { name?: string; brand?: string | { name?: string }; model?: string; mpn?: string; sku?: string; image?: string | string[] | { url?: string }; offers?: { price?: string | number; lowPrice?: string | number } | { price?: string | number }[] };

function jsonLdProduct(html: string): LdProduct | null {
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1].trim());
      const list = Array.isArray(data) ? data : data["@graph"] ?? [data];
      const p = list.find((x: { "@type"?: string | string[] }) => [x?.["@type"]].flat().includes("Product"));
      if (p) return p;
    } catch {
      /* 무시 */
    }
  }
  return null;
}

const toPrice = (v: unknown) => {
  const n = Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

async function isSafeUrl(u: URL) {
  if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) return false;
  try {
    const addrs = await lookup(u.hostname, { all: true });
    return addrs.every((a) => a.family === 4 && !isPrivateHost(a.address));
  } catch {
    return false;
  }
}

/** 리다이렉트를 직접 따라가며 매 단계 내부망 주소를 막습니다. */
async function safeFetch(url: string, init: RequestInit) {
  let current = url;
  for (let i = 0; i < 6; i++) {
    const u = new URL(current);
    if (!(await isSafeUrl(u))) throw new Error("blocked");
    const r = await fetch(u, { ...init, redirect: "manual" });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) {
      current = new URL(loc, u).toString();
      continue;
    }
    return { res: r, finalUrl: current };
  }
  throw new Error("too many redirects");
}

/** 쇼핑몰 상품 링크에서 제품 정보를 최대한 뽑습니다. 막힌 쇼핑몰은 ok=false로 돌려줍니다. */
export async function fetchLinkInfo(raw: string): Promise<LinkInfo> {
  const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+/);
  const url = urlMatch?.[0] ?? raw.trim();
  const base: LinkInfo = { url, name: null, brand: null, model: null, price: null, imageUrl: null, shop: shopFromUrl(url), ok: false };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return base;
  }
  if (!/^https?:$/.test(parsed.protocol) || isPrivateHost(parsed.hostname)) return base;

  // 공유 텍스트에 제품명이 같이 붙어 오는 경우 (예: "[쿠팡] 제품명 https://...")
  const shared = raw.replace(url, "").replace(/\[[^\]]*\]/g, "").trim();
  if (shared.length > 3) base.name = shared.slice(0, 120);

  try {
    const { res: r, finalUrl } = await safeFetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: {
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        "Accept-Language": "ko-KR,ko;q=0.9",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    base.shop = shopFromUrl(finalUrl) ?? base.shop;
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("html")) return base;
    const html = (await r.text()).slice(0, 1_500_000);
    const ld = jsonLdProduct(html);
    const offers = Array.isArray(ld?.offers) ? ld?.offers[0] : ld?.offers;
    const title = ld?.name ?? meta(html, "og:title") ?? meta(html, "twitter:title") ?? decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "");
    const name = title?.replace(/\s*[-|:]\s*(쿠팡|11번가|G마켓|옥션|네이버.*|오늘의집|SSG.*|롯데ON.*)!?\s*$/i, "").trim() || null;
    const img = ld?.image ? (typeof ld.image === "string" ? ld.image : Array.isArray(ld.image) ? ld.image[0] : ld.image.url) : meta(html, "og:image");
    return {
      url: finalUrl.length < 600 ? finalUrl : url,
      name: name ?? base.name,
      brand: (typeof ld?.brand === "string" ? ld.brand : ld?.brand?.name) ?? meta(html, "product:brand") ?? null,
      model: ld?.model ?? ld?.mpn ?? null,
      price: toPrice(offers && "price" in offers ? offers.price : undefined) ?? toPrice(meta(html, "product:price:amount")) ?? toPrice(meta(html, "og:price:amount")),
      imageUrl: img ? new URL(img, finalUrl).toString() : null,
      shop: base.shop,
      ok: Boolean(name),
    };
  } catch {
    return base;
  }
}
