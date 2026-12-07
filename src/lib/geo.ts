import "server-only";

type LatLng = { lat: number; lng: number };

/** 주소 → 좌표. 카카오 키가 있으면 카카오 로컬, 없으면 Open-Meteo 지명 검색(대략값). */
export async function geocode(address: string, sigungu: string, village: string): Promise<LatLng | null> {
  const key = process.env.KAKAO_REST_KEY;
  try {
    if (key) {
      const r = await fetch(`https://dapi.kakao.com/v2/local/search/address.json?query=${encodeURIComponent(address)}`, {
        headers: { Authorization: `KakaoAK ${key}` },
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) {
        const j = await r.json();
        const d = j.documents?.[0];
        if (d) return { lat: Number(d.y), lng: Number(d.x) };
      }
    }
    const strip = (w: string) => {
      const x = w.replace(/(특별자치시|특별자치도|광역시|특별시|시|군|구|읍|면|동|리)$/, "");
      return x.length >= 2 ? x : w;
    };
    const key2 = (w: string) =>
      w.replace(/^(충청|전라|경상)(북|남)도?/, (_, a: string, b: string) => ({ 충청: "충", 전라: "전", 경상: "경" })[a] + b).slice(0, 2);
    const sidoKey = key2(sigungu.split(" ")[0] ?? "");
    const words = [village.split(" ").pop() ?? "", ...sigungu.split(" ").slice(1).reverse(), sigungu.split(" ")[0] ?? ""].filter(Boolean);
    const queries = [...new Set(words.flatMap((w) => [w, strip(w)]))];
    for (const q of queries) {
      const r = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&language=ko&countryCode=KR`,
        { signal: AbortSignal.timeout(4000) },
      );
      if (!r.ok) continue;
      const j = await r.json();
      const list: { latitude: number; longitude: number; admin1?: string }[] = j.results ?? [];
      // 같은 시·도 안의 결과만 씀 (동명이인 지명 방지)
      const hit = list.find((x) => !sidoKey || key2(x.admin1 ?? "") === sidoKey);
      if (hit) return { lat: hit.latitude, lng: hit.longitude };
    }
  } catch {
    // 네트워크 실패는 무시하고 좌표 없이 진행 (같은 시·군·구로 이웃 묶음)
  }
  return null;
}
