/** Web Crypto helpers. They run in Convex's default runtime and in tests. */

const enc = new TextEncoder();
const dec = new TextDecoder();

const toHex = (b: ArrayBuffer | Uint8Array) =>
  Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(body)));
}

/** Compares without leaking where two strings differ. */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ (y[i % Math.max(1, y.length)] ?? 0);
  return diff === 0;
}

function masterKey(): string {
  const key = process.env.MYBAD_ENCRYPTION_KEY;
  if (!key || key.length < 32) {
    throw new Error("MYBAD_ENCRYPTION_KEY is missing or shorter than 32 characters");
  }
  return key;
}

async function aesKey(): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(masterKey()));
  return await crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** `owner` is bound in, so a sealed value copied to another row won't open. */
export async function seal(plain: string, owner: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(owner) }, await aesKey(), enc.encode(plain),
  );
  return `v1.${toB64(iv)}.${toB64(new Uint8Array(data))}`;
}

export async function open(sealed: string, owner: string): Promise<string> {
  const [version, iv, data] = sealed.split(".");
  if (version !== "v1" || !iv || !data) throw new Error("Stored secret is in an unknown format");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(iv), additionalData: enc.encode(owner) }, await aesKey(), fromB64(data),
  );
  return dec.decode(plain);
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function randomToken(length: number): string {
  // 31 symbols; reject the top of the byte range so every symbol is equally likely.
  let out = "";
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < 248 && out.length < length) out += ALPHABET[b % 31];
    }
  }
  return out;
}
