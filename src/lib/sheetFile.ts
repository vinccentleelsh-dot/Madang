import { strFromU8, unzipSync } from "fflate";

/**
 * 엑셀(.xlsx)·CSV 파일을 글자 표로 읽습니다. 브라우저에서만 쓰고, 파일 원본은 서버로 보내지 않아요.
 * 계산식은 엑셀이 저장해 둔 결과값만 읽습니다(결과가 없으면 빈칸).
 */
export type SheetTable = { name: string; rows: string[][] };

export class SheetFileError extends Error {}

const MAX_ENTRY = 60 * 1024 * 1024;
const MAX_ROWS = 5000;
const MAX_COLS = 100;

export function readSheetFile(fileName: string, bytes: Uint8Array): SheetTable[] {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readXlsx(bytes);
  // 옛 .xls와 암호가 걸린 .xlsx는 같은 머리글(OLE)로 시작해요
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf)
    throw new SheetFileError("암호가 걸렸거나 옛 형식(.xls)인 파일이에요. 엑셀에서 암호를 풀고 '다른 이름으로 저장 → Excel 통합 문서(.xlsx)'로 저장해 주세요.");
  if (/\.(csv|tsv|txt)$/i.test(fileName)) return [{ name: fileName.replace(/\.[^.]+$/, ""), rows: parseCsv(decodeText(bytes)) }];
  throw new SheetFileError("엑셀(.xlsx)이나 CSV 파일만 읽을 수 있어요.");
}

// ── CSV ────────────────────────────────────────────────

/** 한글 엑셀이 저장한 CSV는 EUC-KR(CP949)인 경우가 많아, UTF-8로 안 읽히면 바꿔 읽습니다. */
function decodeText(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const first = src.slice(0, src.search(/[\r\n]|$/));
  const sep = first.includes("\t") ? "\t" : !first.includes(",") && first.includes(";") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < src.length && rows.length < MAX_ROWS; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (ch === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") endRow();
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) endRow();
  return rows;
}

// ── XLSX ───────────────────────────────────────────────

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function unescapeXml(s: string) {
  return s
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
      if (name) return ENTITIES[name] ?? all;
      const code = hex ? parseInt(hex, 16) : Number(dec);
      return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/_x000D_/g, "");
}

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`(?:^|\\s)(?:\\w+:)?${name}=(?:"([^"]*)"|'([^']*)')`));
  return m ? unescapeXml(m[1] ?? m[2]) : null;
};

/** <t> 글자만 모읍니다. 일본어식 발음 표기(<rPh>)는 뺍니다. */
const textOf = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => unescapeXml(m[1] ?? "")).join("");

/** "AB12" → [11, 27] (0부터 셈) */
function cellPos(ref: string): [number, number] | null {
  const m = ref.match(/^([A-Z]{1,3})(\d+)$/);
  if (!m) return null;
  let col = 0;
  for (const ch of m[1]) col = col * 26 + ch.charCodeAt(0) - 64;
  return [Number(m[2]) - 1, col - 1];
}

/** 엑셀 날짜 숫자 → YYYY-MM-DD */
export function serialToDate(n: number, date1904 = false) {
  const days = Math.floor(n) + (date1904 ? 1462 : 0);
  return new Date(Date.UTC(1899, 11, 30) + days * 864e5).toISOString().slice(0, 10);
}

/** 0.1+0.2 같은 부동소수점 꼬리를 없앤 숫자 글자 */
const numText = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) ? String(Number(n.toPrecision(15))) : v;
};

function readXlsx(bytes: Uint8Array): SheetTable[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/i.test(f.name)) return false;
        if (f.originalSize > MAX_ENTRY) throw new SheetFileError("표가 너무 커요. 제품 목록만 따로 저장해서 올려 주세요.");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof SheetFileError) throw e;
    throw new SheetFileError("파일이 깨져서 읽지 못했어요. 엑셀에서 다시 저장해 주세요.");
  }
  // 어떤 프로그램은 태그에 접두어(<x:row>)를 붙여 저장해요
  const xml = (path: string) => {
    const key = Object.keys(files).find((k) => k.toLowerCase() === path.toLowerCase());
    return key ? strFromU8(files[key]).replace(/<(\/?)[A-Za-z]\w*:/g, "<$1") : "";
  };

  const book = xml("xl/workbook.xml");
  if (!book) throw new SheetFileError("엑셀(.xlsx) 파일이 아니에요.");
  const date1904 = /<workbookPr\b[^>]*date1904=["'](1|true)["']/.test(book);
  const targets = new Map([...xml("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)].map(([t]) => [attr(t, "Id"), attr(t, "Target") ?? ""]));
  const strings = [...xml("xl/sharedStrings.xml").matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => textOf(m[1] ?? ""));
  const isDate = dateStyles(xml("xl/styles.xml"));

  const out: SheetTable[] = [];
  for (const [tag] of book.matchAll(/<sheet\b[^>]*>/g)) {
    if (/hidden/i.test(attr(tag, "state") ?? "")) continue;
    const target = targets.get(attr(tag, "id")) ?? "";
    const sheet = xml(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    if (sheet) out.push({ name: attr(tag, "name") ?? "", rows: readRows(sheet, strings, isDate, date1904) });
  }
  return out;
}

/** 셀 서식 번호 → 날짜 서식인지 */
function dateStyles(styles: string): boolean[] {
  const custom = new Map([...styles.matchAll(/<numFmt\b[^>]*>/g)].map(([t]) => [attr(t, "numFmtId"), attr(t, "formatCode") ?? ""]));
  const xfs = styles.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] ?? "";
  return [...xfs.matchAll(/<xf\b[^>]*>/g)].map(([t]) => {
    const id = Number(attr(t, "numFmtId") ?? 0);
    const code = custom.get(String(id));
    if (code != null) return /[yd]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
    return (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58);
  });
}

function readRows(sheet: string, strings: string[], isDate: boolean[], date1904: boolean): string[][] {
  const rows: string[][] = [];
  let r = -1;
  for (const [, rowAttrs, rowBody = ""] of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const at = Number(attr(rowAttrs, "r"));
    r = at > 0 ? at - 1 : r + 1;
    if (r >= MAX_ROWS) break;
    const row: string[] = [];
    let c = -1;
    for (const [, attrs, body = ""] of rowBody.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      c = cellPos(attr(attrs, "r") ?? "")?.[1] ?? c + 1;
      if (c >= MAX_COLS) break;
      const type = attr(attrs, "t") ?? "n";
      const v = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1];
      let text = "";
      if (type === "inlineStr") text = textOf(body);
      else if (v == null || type === "e") text = "";
      else if (type === "s") text = strings[Number(v)] ?? "";
      else if (type === "n") text = isDate[Number(attr(attrs, "s") ?? -1)] && Number(v) >= 1 ? serialToDate(Number(v), date1904) : numText(v);
      else text = unescapeXml(v);
      row[c] = text.trim();
    }
    rows[r] = Array.from(row, (x) => x ?? "");
  }
  const filled = Array.from(rows, (x) => x ?? []);

  // 세로로 합친 칸은 첫 칸에만 값이 있어요. 아래 칸에도 같은 값을 넣어 줍니다. (가로로 합친 제목은 그대로)
  for (const [tag] of sheet.matchAll(/<mergeCell\b[^>]*>/g)) {
    const [a, b] = (attr(tag, "ref") ?? "").split(":").map(cellPos);
    if (!a || !b || a[1] !== b[1]) continue;
    const value = filled[a[0]]?.[a[1]];
    if (!value) continue;
    for (let i = a[0] + 1; i <= b[0] && i < filled.length; i++) {
      while (filled[i].length <= a[1]) filled[i].push("");
      filled[i][a[1]] = value;
    }
  }
  return filled;
}
