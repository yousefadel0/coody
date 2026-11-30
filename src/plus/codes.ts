// Signed Coody Plus codes. No server: the app holds only the PUBLIC key, so it can check a code
// but never make one. Codes are made on the admin's phone with the private key.
// A code = base64url(payload) + "." + base64url(ECDSA P-256 signature)
import { PLUS_PUBLIC_KEY } from "./public-key";

export interface PlusPayload {
  d: string; // device code
  e: number; // expires (ms since epoch)
  i: number; // issued (ms)
  p: "plus";
}

const b64u = (bytes: Uint8Array) => {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const ALG = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;

/** Short, readable device code like "K7Q-92X" (no 0/O/1/I confusion). */
export function newDeviceCode(rand: () => number = Math.random): string {
  const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += A[Math.floor(rand() * A.length)];
  return `${s.slice(0, 3)}-${s.slice(3)}`;
}
export const normDevice = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^(.{3})(.{3})$/, "$1-$2");

export async function signCode(payload: PlusPayload, privateKey: JsonWebKey | CryptoKey): Promise<string> {
  const key = privateKey instanceof CryptoKey ? privateKey : await crypto.subtle.importKey("jwk", privateKey, ALG, false, ["sign"]);
  const body = new TextEncoder().encode(JSON.stringify(payload));
  const sig = new Uint8Array(await crypto.subtle.sign(SIGN, key, body));
  return `${b64u(body)}.${b64u(sig)}`;
}

/** Accepts the bare code, or a whole message / link that contains it. */
export function extractCode(text: string): string | null {
  const m = text.match(/([A-Za-z0-9_-]{20,})\.([A-Za-z0-9_-]{40,})/);
  return m ? `${m[1]}.${m[2]}` : null;
}

export type Check = { ok: true; payload: PlusPayload } | { ok: false; reason: "bad" | "device" | "expired" };

export async function verifyCode(code: string, device: string, now = Date.now(), publicJwk: JsonWebKey = PLUS_PUBLIC_KEY): Promise<Check> {
  try {
    const [body, sig] = code.split(".");
    const key = await crypto.subtle.importKey("jwk", publicJwk, ALG, false, ["verify"]);
    const bodyBytes = unb64u(body);
    const ok = await crypto.subtle.verify(SIGN, key, unb64u(sig), bodyBytes);
    if (!ok) return { ok: false, reason: "bad" };
    const payload = JSON.parse(new TextDecoder().decode(bodyBytes)) as PlusPayload;
    if (payload?.p !== "plus" || typeof payload.d !== "string" || !Number.isFinite(payload.e)) return { ok: false, reason: "bad" };
    if (normDevice(payload.d) !== normDevice(device)) return { ok: false, reason: "device" };
    if (payload.e < now) return { ok: false, reason: "expired" };
    return { ok: true, payload };
  } catch {
    return { ok: false, reason: "bad" };
  }
}
