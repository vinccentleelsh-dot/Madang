// 도면 잠그기: 브라우저의 WebCrypto만 써요. 도면 암호·복구 코드·열쇠는 이 기기를 떠나지 않아요.
//
//   도면 열쇠(무작위 256비트) ── 파일 조각과 이름·메모를 AES-256-GCM으로 잠금
//     ├ 도면 암호에서 만든 열쇠로 감싼 것 ┐ 이 둘만 서버에 저장.
//     └ 복구 코드에서 만든 열쇠로 감싼 것 ┘ 암호를 바꿔도 도면을 다시 올릴 필요가 없어요.
import type { DrawingInfo } from "./drawings";

/** 열쇠를 감싼 것. salt·box는 base64 */
export type WrappedKey = { salt: string; iterations: number; box: string };
export type Vault = { byPassphrase: WrappedKey; byRecovery: WrappedKey };

/** OWASP 권장값 (PBKDF2-HMAC-SHA256) */
export const ITERATIONS = 600_000;
export const MIN_PASSPHRASE = 10;

type Bytes = Uint8Array<ArrayBuffer>;
const random = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));
const utf8 = (s: string): Bytes => new TextEncoder().encode(s) as Bytes;

export function toBase64(b: Uint8Array) {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromBase64 = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) as Bytes;

/** AES-GCM: [난수 12][잠근 내용][확인값 16]. label이 다르면 안 열려서, 조각을 바꿔치기하거나 빼도 드러나요. */
async function lock(key: CryptoKey, data: Bytes, label: string): Promise<Bytes> {
  const iv = random(12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8(label) }, key, data));
  const out = new Uint8Array(12 + body.length);
  out.set(iv);
  out.set(body, 12);
  return out;
}
async function unlock(key: CryptoKey, box: Bytes, label: string): Promise<Bytes> {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: box.subarray(0, 12), additionalData: utf8(label) }, key, box.subarray(12)));
}

const aes = (raw: Bytes) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

async function secretKey(secret: string, salt: Bytes, iterations: number) {
  const base = await crypto.subtle.importKey("raw", utf8(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function wrap(raw: Bytes, secret: string): Promise<WrappedKey> {
  const salt = random(16);
  return { salt: toBase64(salt), iterations: ITERATIONS, box: toBase64(await lock(await secretKey(secret, salt, ITERATIONS), raw, "madang:vault")) };
}
/** 암호가 틀리면 null */
async function unwrap(w: WrappedKey, secret: string): Promise<Bytes | null> {
  try {
    return await unlock(await secretKey(secret, fromBase64(w.salt), w.iterations), fromBase64(w.box), "madang:vault");
  } catch {
    return null;
  }
}

/** 기기마다 한글을 다르게 보내도(맥의 풀어 쓰기, 전각 문자) 같은 암호가 되게 */
const cleanPassphrase = (s: string) => s.normalize("NFKC").trim();

export function passphraseProblem(s: string): string | null {
  const p = cleanPassphrase(s);
  if ([...p].length < MIN_PASSPHRASE) return `${MIN_PASSPHRASE}자 이상으로 정해 주세요.`;
  if (/^[\d\s-]+$/.test(p)) return "숫자만으로는 쉽게 풀려요. 낱말을 섞어 주세요.";
  if (new Set(p).size < 5) return "같은 글자가 너무 많아요.";
  return null;
}

// 헷갈리는 글자(O·I·L·U)를 뺀 32글자. 적을 때 O는 0, I·L은 1로 읽어 줘요.
const CODE = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
/** 복구 코드: 무작위 120비트를 4글자씩 6묶음으로 */
const newRecoveryCode = () => Array.from(random(24), (b, i) => (i && i % 4 === 0 ? "-" : "") + CODE[b % 32]).join("");
const cleanCode = (s: string) => s.normalize("NFKC").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");

export async function createVault(passphrase: string): Promise<{ vault: Vault; key: CryptoKey; recoveryCode: string }> {
  const raw = random(32);
  const recoveryCode = newRecoveryCode();
  const [byPassphrase, byRecovery, key] = await Promise.all([wrap(raw, cleanPassphrase(passphrase)), wrap(raw, cleanCode(recoveryCode)), aes(raw)]);
  return { vault: { byPassphrase, byRecovery }, key, recoveryCode };
}

const openRaw = (vault: Vault, by: "passphrase" | "recovery", secret: string) =>
  by === "passphrase" ? unwrap(vault.byPassphrase, cleanPassphrase(secret)) : unwrap(vault.byRecovery, cleanCode(secret));

/** 틀리면 null */
export async function openVault(vault: Vault, passphrase: string): Promise<CryptoKey | null> {
  const raw = await openRaw(vault, "passphrase", passphrase);
  return raw && aes(raw);
}

/** 지금 암호나 복구 코드로 열어 새 암호로 다시 감싸요. 틀리면 null */
export async function changePassphrase(vault: Vault, by: "passphrase" | "recovery", secret: string, next: string) {
  const raw = await openRaw(vault, by, secret);
  return raw && { byPassphrase: await wrap(raw, cleanPassphrase(next)), key: await aes(raw) };
}

const partLabel = (id: string, n: number, count: number) => `madang:drawing:${id}:${n}/${count}`;
export const lockPart = (key: CryptoKey, id: string, n: number, count: number, data: ArrayBuffer) => lock(key, new Uint8Array(data), partLabel(id, n, count));
export const unlockPart = (key: CryptoKey, id: string, n: number, count: number, box: Bytes) => unlock(key, box, partLabel(id, n, count));

const planLabel = (homeId: string, part: string) => `madang:plan:${homeId}:${part}`;
/** 우리 집 그림과 밑에 깐 도면 사진 (src/lib/planStore.ts) */
export const lockPlan = (key: CryptoKey, homeId: string, part: string, data: Bytes) => lock(key, data, planLabel(homeId, part));
export const unlockPlan = (key: CryptoKey, homeId: string, part: string, box: Bytes) => unlock(key, box, planLabel(homeId, part));

export const lockInfo = async (key: CryptoKey, id: string, info: DrawingInfo) => toBase64(await lock(key, utf8(JSON.stringify(info)), `madang:info:${id}`));
export async function unlockInfo(key: CryptoKey, id: string, box: string): Promise<DrawingInfo> {
  return JSON.parse(new TextDecoder().decode(await unlock(key, fromBase64(box), `madang:info:${id}`)));
}
