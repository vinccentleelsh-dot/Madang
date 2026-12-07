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
    for (const q of [village, sigungu.split(" ").pop() ?? ""].filter(Boolean)) {
      const r = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=ko&countryCode=KR`,
        { signal: AbortSignal.timeout(4000) },
      );
      if (!r.ok) continue;
      const j = await r.json();
      const hit = j.results?.find((x: { admin2?: string; admin1?: string }) =>
        sigungu ? [x.admin2, x.admin1].some((a) => a && sigungu.includes(a.replace(/(시|군|구)$/, ""))) : true,
      ) ?? j.results?.[0];
      if (hit) return { lat: hit.latitude, lng: hit.longitude };
    }
  } catch {
    // 네트워크 실패는 무시하고 좌표 없이 진행 (같은 시·군·구로 이웃 묶음)
  }
  return null;
}
