// 쇼핑 앱이나 브라우저에서 '공유'하거나 복사해 온 글에서 상품 이름·가격·주소를 찾습니다 (순수 함수).
// 네이버처럼 서버가 상품 화면을 못 읽는 곳은 이 글이 이름을 아는 유일한 길이에요.

export type Shared = { url: string; name: string | null; price: number | null };

const URL_RE = /https?:\/\/[^\s"'<>]+/;
/** 상품 이름이 아니라 쇼핑몰이나 화면의 이름, 막혔을 때 나오는 제목 */
const NOT_NAME = /^(네이버\s*(플러스\s*)?(쇼핑|스토어|페이|브랜드\s*스토어)?|스마트\s*스토어|naver|쿠팡!?|11번가|G마켓|옥션|오늘의집|로그인|공유(하기)?|상품\s*(상세|정보)|구매하기|장바구니|\d+)$|에러\s*페이지|시스템\s*오류|접속이\s*일시적|access denied|just a moment|캡차|captcha|보안\s*(확인|문자)/i;

export const isProductName = (s: string) => s.trim().length > 1 && !NOT_NAME.test(s.trim());

/** 쇼핑몰이 화면 제목 뒤에 붙이는 이름을 뗍니다. 네이버는 '상품명 : 스토어명' */
export function trimShopName(title: string, url = ""): string {
  const t = title.replace(/\s*[-|:]\s*(쿠팡|11번가|G마켓|옥션|네이버.*|오늘의집|SSG.*|롯데ON.*)!?\s*$/i, "").trim();
  return /naver\.(com|me)/.test(url) ? t.replace(/\s+:\s+[^:]{1,40}$/, "").trim() || t : t;
}

const priceIn = (s: string) => {
  const m = s.match(/(?<![\d,.])(\d{1,3}(?:,\d{3})+|\d{3,8})\s*원/);
  const n = m && Number(m[1].replaceAll(",", ""));
  return n && n < 1e9 ? n : null;
};

export function readShared(...parts: (string | null | undefined)[]): Shared {
  const all = parts.filter((p): p is string => !!p?.trim());
  const url = all.map((p) => p.match(URL_RE)?.[0]).find(Boolean) ?? "";
  const lines = all.flatMap((p) => p.split(/\r?\n/)).map((l) => l.replace(URL_RE, " ").replace(/^\s*\[[^\]]{1,12}\]/, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
  // 가격만 적힌 줄은 이름이 될 수 없어요
  const names = lines.map((l) => trimShopName(l, url)).filter((l) => isProductName(l) && l.replace(/[\d,.\s원%할인가판매최저무료배송]/g, "").length > 1);
  return { url, name: names[0]?.slice(0, 120) ?? null, price: lines.map(priceIn).find((n) => n != null) ?? null };
}

/** PC의 즐겨찾기 단추: 보고 있는 상품 화면에서 이름·가격·사진 주소를 읽어 마당의 새 기록 화면을 엽니다. 읽는 일은 이용자의 브라우저에서만 해요 */
export function bookmarklet(origin: string): string {
  const code = `(()=>{const d=document,m=k=>(d.querySelector('meta[property="'+k+'"],meta[name="'+k+'"]')||{}).content||"";let n="",p="",i="",b="";for(const s of d.querySelectorAll('script[type="application/ld+json"]'))try{const j=JSON.parse(s.textContent);for(const x of [].concat(j["@graph"]||j))if([].concat(x["@type"]).includes("Product")){const o=[].concat(x.offers||[])[0]||{};n=x.name||n;p=o.price||o.lowPrice||p;i=[].concat(x.image||"")[0]||i;b=(x.brand&&x.brand.name)||x.brand||b}}catch(e){}p=p||m("product:price:amount");if(!p){const e=[...d.querySelectorAll("strong,em,b,span")].slice(0,6000).find(e=>/^\\d{1,3}(,\\d{3})+원?$/.test(e.textContent.trim()));p=e?e.textContent.trim():""}const q=new URLSearchParams({title:n||m("og:title")||d.title,price:String(p),img:typeof i=="string"&&i||m("og:image"),brand:typeof b=="string"?b:"",url:location.href});const u=${JSON.stringify(origin)}+"/products/new?"+q;open(u,"_blank")||(location.href=u)})()`;
  return `javascript:${encodeURIComponent(code)}`;
}
