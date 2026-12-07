/** 주소 글자에서 시·도, 시·군·구, 읍면동(마을)을 뽑습니다. 이미 값이 있으면 그대로 둡니다. */
export function fillRegion(a: { address: string; sido: string; sigungu: string; village: string }) {
  const t = a.address.replace(/\(.*?\)/g, " ").trim().split(/\s+/).filter(Boolean);
  let sido = a.sido.trim();
  let sigungu = a.sigungu.trim();
  let village = a.village.trim();
  if (!sido && t[0]) sido = t[0];
  if (!sigungu) {
    const i = t.findIndex((w, idx) => idx > 0 && /(시|군|구)$/.test(w));
    if (i > 0) sigungu = /시$/.test(t[i]) && t[i + 1] && /구$/.test(t[i + 1]) ? `${t[i]} ${t[i + 1]}` : t[i];
    // 세종특별자치시처럼 시·군·구가 없는 곳은 시·도를 그대로 씀
    else if (/세종/.test(sido)) sigungu = sido;
  }
  if (!village) village = t.find((w) => /(읍|면|동|리|가)$/.test(w) && w !== sigungu) ?? "";
  return { address: a.address.trim(), sido, sigungu: sigungu || sido, village };
}
