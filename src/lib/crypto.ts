/* ── رمزنگاری اعتبارنامه‌ها (PBKDF2-SHA256 روی WebCrypto) ──────────
   رمز عبور هرگز به‌صورت متن ساده ذخیره یا منتقل نمی‌شود. */

export const PBKDF2_ITERATIONS = 150_000;
const KEY_BITS = 256;
const SALT_BYTES = 16;

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) {
    throw new Error("رمزنگاری امن در دسترس نیست؛ سامانه باید از طریق HTTPS یا localhost باز شود");
  }
  return s;
}

const toHex = (buf: ArrayBuffer): string =>
  Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");

export function randomSalt(): string {
  const bytes = new Uint8Array(SALT_BYTES);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes.buffer);
}

export async function hashPassword(pass: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await subtle().importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle().deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: PBKDF2_ITERATIONS },
    key,
    KEY_BITS,
  );
  return toHex(bits);
}

/** مقایسه با زمان ثابت تا از نشت اطلاعات از طریق زمان پاسخ جلوگیری شود */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(pass: string, salt: string, hash: string): Promise<boolean> {
  if (!salt || !hash) return false;
  return timingSafeEqual(await hashPassword(pass, salt), hash);
}
