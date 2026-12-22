import { PRODUCT_CATEGORIES } from "@/lib/constants";

/** 제품 이름으로 분류 짐작 */
export function guessCategory(name: string) {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [
    [/등|조명|led|전구|콘센트|스위치|멀티탭|센서등|투광/, "light"],
    [/수도|배관|밸브|호스|수전|부동전|배수|펌프/, "water"],
    [/보일러|난로|히터|에어컨|열선|온수/, "heat"],
    [/스테인|페인트|오일|실리콘|코킹|방수/, "paint"],
    [/지붕|슁글|기와|물받이|우수|외벽|사이딩/, "exterior"],
    [/잔디|비료|퇴비|씨앗|모종|화분|전정|예초|멀칭|흙/, "garden"],
    [/드릴|그라인더|톱|사다리|공구|고압세척|송풍/, "tool"],
    [/그릴|바베큐|숯|화로|캠핑|파라솔/, "bbq"],
  ];
  return rules.find(([re]) => re.test(n))?.[1] ?? "etc";
}

/** 표에 적힌 분류 이름(가구, 욕실, 타일…)을 앱 분류로 바꿉니다. 모르면 제품 이름으로 짐작합니다. */
export function categoryFromLabel(label: string, name: string) {
  const l = label.replace(/\s/g, "");
  const same = PRODUCT_CATEGORIES.find((c) => c.label === l || c.value === l);
  if (same) return same.value;
  if (/욕실|도기|위생/.test(l)) return /거울|걸이|선반|천장|수납|하부장|상부장/.test(name) ? "interior" : "water";
  const rules: [RegExp, string][] = [
    [/냉난방|에어컨|보일러|난방/, "heat"],
    [/가전|실링팬|스마트홈|cctv/i, "appliance"],
    [/조명|전기|전등/, "light"],
    [/정원|조경|식물|나무|텃밭/, "garden"],
    [/바베큐|캠핑/, "bbq"],
    [/공구|장비|운동/, "tool"],
    [/수도|배관|수전/, "water"],
    [/외장|외벽|지붕|데크/, "exterior"],
    [/타일|페인트|도장|벽지|바닥|마루|마감/, "paint"],
    [/가구|블라인드|커튼|인테리어|유리|^문$|도어|침구|소품/, "interior"],
  ];
  return rules.find(([re]) => re.test(l))?.[1] ?? guessCategory(name);
}
