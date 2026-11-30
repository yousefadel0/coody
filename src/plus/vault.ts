// The admin's safe. The private key AND the subscriber list are stored ENCRYPTED with the admin's
// password (PBKDF2-SHA256 → AES-GCM). Without the password, what's in the browser is useless.
// After unlocking, the private key lives only in memory as a NON-extractable key: it can sign,
// but no script can read it out.
const enc = new TextEncoder();
const dec = new TextDecoder();
export const ITERATIONS = 600_000;

const b64 = (b: Uint8Array) => {
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
};
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export interface Sealed {
  iv: string;
  ct: string;
}
export interface Vault {
  v: 1;
  salt: string;
  iter: number;
  key: Sealed; // the private key (JWK)
  data: Sealed; // the subscriber list
}
export interface Session {
  aes: CryptoKey; // derived from the password, non-extractable
  sign: CryptoKey; // the private key, non-extractable
  salt: string;
  iter: number;
}

export async function deriveAes(password: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function seal(aes: CryptoKey, value: unknown): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, enc.encode(JSON.stringify(value))));
  return { iv: b64(iv), ct: b64(ct) };
}
export async function open<T>(aes: CryptoKey, s: Sealed): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(s.iv) }, aes, unb64(s.ct));
  return JSON.parse(dec.decode(pt)) as T;
}
const importSign = (jwk: JsonWebKey) => crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);

/** First time: lock the pasted private key and the (current) list with a new password. */
export async function createVault(password: string, jwk: JsonWebKey, data: unknown, iter = ITERATIONS): Promise<{ vault: Vault; session: Session }> {
  const saltB = crypto.getRandomValues(new Uint8Array(16));
  const aes = await deriveAes(password, saltB, iter);
  const salt = b64(saltB);
  const vault: Vault = { v: 1, salt, iter, key: await seal(aes, jwk), data: await seal(aes, data) };
  return { vault, session: { aes, sign: await importSign(jwk), salt, iter } };
}

/** Wrong password → throws (AES-GCM refuses to decrypt). */
export async function unlockVault<T>(vault: Vault, password: string): Promise<{ session: Session; data: T }> {
  const aes = await deriveAes(password, unb64(vault.salt), vault.iter);
  const jwk = await open<JsonWebKey>(aes, vault.key);
  const data = await open<T>(aes, vault.data);
  return { session: { aes, sign: await importSign(jwk), salt: vault.salt, iter: vault.iter }, data };
}

/** Encrypted backup file: same password, carries its own salt so it can be opened later. */
export interface Backup {
  coodyBackup: 1;
  salt: string;
  iter: number;
  data: Sealed;
}
export async function sealBackup(s: Session, data: unknown): Promise<Backup> {
  return { coodyBackup: 1, salt: s.salt, iter: s.iter, data: await seal(s.aes, data) };
}
export async function openBackup<T>(b: Backup, s: Session, password?: string): Promise<T> {
  const aes = b.salt === s.salt && b.iter === s.iter ? s.aes : await deriveAes(password ?? "", unb64(b.salt), b.iter);
  return open<T>(aes, b.data);
}
