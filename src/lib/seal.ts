// DB가 통째로 유출돼도 읽을 수 없게, 민감한 칸을 DB 밖의 열쇠(DATA_KEY)로 잠급니다. AES-256-GCM.
// - 열쇠가 없으면 예전처럼 평문으로 저장합니다 (로컬 개발, 열쇠 등록 전).
// - 평문으로 남아 있는 예전 값은 그대로 읽힙니다.
// - 잠긴 값을 맞는 열쇠 없이 읽으면 오류를 냅니다. 잠긴 글자가 화면에 나오거나 다시 저장되면 안 되기 때문입니다.
// 서버 전용입니다. schema.ts와 테스트가 함께 써서 "server-only"는 붙이지 않았습니다.
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes } from "node:crypto";

const TEXT = /^enc1\.([0-9a-f]{8})\.([A-Za-z0-9_-]{38,})$/;
const BYTES = Buffer.from("MDENC1");
const KID_LEN = 8;
const IV = 12;
const TAG = 16;

type Key = { kid: string; enc: Buffer; mac: Buffer };

/** 열쇠 확인 번호. 열쇠 자체는 알 수 없습니다. /key 화면과 같은 계산이어야 합니다. */
export const keyCheck = (secret: string) => createHash("sha256").update(`madang-key:${secret}`).digest("hex").slice(0, KID_LEN);

let cache: { raw: string; keys: Key[] } | undefined;

/** 첫 번째가 새로 잠글 때 쓰는 열쇠, 나머지는 예전 것을 여는 열쇠 (DATA_KEY=새열쇠,옛열쇠) */
function keys(): Key[] {
  const raw = process.env.DATA_KEY?.trim() ?? "";
  if (cache?.raw === raw) return cache.keys;
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      if (s.length < 32) throw new Error("DATA_KEY가 너무 짧아요. 32자 이상이어야 해요");
      const derive = (info: string) => Buffer.from(hkdfSync("sha256", s, "madang", info, 32));
      return { kid: keyCheck(s), enc: derive("enc"), mac: derive("mac") };
    });
  cache = { raw, keys: list };
  return list;
}

export const sealOn = () => keys().length > 0;
export const currentKid = () => keys()[0]?.kid ?? null;

function keyFor(kid: string): Key {
  const k = keys().find((x) => x.kid === kid);
  if (!k) throw new Error(`잠긴 값을 열 열쇠가 없어요 (확인 번호 ${kid})`);
  return k;
}

function lock(k: Key, plain: Buffer): Buffer {
  const iv = randomBytes(IV);
  const c = createCipheriv("aes-256-gcm", k.enc, iv);
  return Buffer.concat([iv, c.update(plain), c.final(), c.getAuthTag()]);
}

function unlock(k: Key, box: Buffer): Buffer {
  const d = createDecipheriv("aes-256-gcm", k.enc, box.subarray(0, IV), { authTagLength: TAG });
  d.setAuthTag(box.subarray(box.length - TAG));
  return Buffer.concat([d.update(box.subarray(IV, box.length - TAG)), d.final()]);
}

export const isSealed = (s: string) => TEXT.test(s);

export function seal(plain: string): string {
  const k = keys()[0];
  return k ? `enc1.${k.kid}.${lock(k, Buffer.from(plain, "utf8")).toString("base64url")}` : plain;
}

export function unseal(stored: string): string {
  const m = TEXT.exec(stored);
  return m ? unlock(keyFor(m[1]), Buffer.from(m[2], "base64url")).toString("utf8") : stored;
}

export const isSealedBytes = (b: Buffer) => b.length > BYTES.length + KID_LEN + IV + TAG && b.subarray(0, BYTES.length).equals(BYTES);

export function sealBytes(plain: Buffer): Buffer {
  const k = keys()[0];
  return k ? Buffer.concat([BYTES, Buffer.from(k.kid, "ascii"), lock(k, plain)]) : plain;
}

export function unsealBytes(stored: Buffer): Buffer {
  if (!isSealedBytes(stored)) return stored;
  const at = BYTES.length + KID_LEN;
  return unlock(keyFor(stored.subarray(BYTES.length, at).toString("ascii")), stored.subarray(at));
}

const hmac = (k: Key, s: string) => createHmac("sha256", k.mac).update(s).digest("base64url");

/** 잠근 이메일을 찾기 위한 색인 값. 열쇠 없이는 이메일을 넣어 맞춰 볼 수도 없습니다. */
export const emailKey = (email: string): string | null => {
  const k = keys()[0];
  return k ? hmac(k, `email:${email}`) : null;
};
/** 열쇠를 바꾼 뒤에도 찾을 수 있게 가진 열쇠 모두로 계산한 색인 값 */
export const emailKeys = (email: string): string[] => keys().map((k) => hmac(k, `email:${email}`));

/** 공유 링크의 무작위 값을 찾기 위한 해시. 유출된 해시로는 링크를 열 수 없습니다. */
export const tokenHash = (token: string) => createHash("sha256").update(`link:${token}`).digest("base64url");
