import { describe, expect, it } from "vitest";
import { extractCode, normDevice, newDeviceCode, signCode, verifyCode } from "../../src/plus/codes";

async function keys() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { priv: await crypto.subtle.exportKey("jwk", k.privateKey), pub: await crypto.subtle.exportKey("jwk", k.publicKey) };
}

describe("Coody Plus codes (no server)", () => {
  it("a code signed with the private key unlocks exactly that device until it expires", async () => {
    const { priv, pub } = await keys();
    const now = Date.UTC(2026, 11, 1);
    const code = await signCode({ d: "K7Q-92X", e: now + 30 * 864e5, i: now, p: "plus" }, priv);
    expect(await verifyCode(code, "k7q92x", now, pub)).toMatchObject({ ok: true });
    expect(await verifyCode(code, "M3P-11A", now, pub)).toEqual({ ok: false, reason: "device" }); // shared with a friend
    expect(await verifyCode(code, "K7Q-92X", now + 31 * 864e5, pub)).toEqual({ ok: false, reason: "expired" });
  });

  it("can't be forged or edited", async () => {
    const { priv, pub } = await keys();
    const other = await keys();
    const now = Date.now();
    const forged = await signCode({ d: "K7Q-92X", e: now + 1e9, i: now, p: "plus" }, other.priv);
    expect(await verifyCode(forged, "K7Q-92X", now, pub)).toEqual({ ok: false, reason: "bad" });
    const real = await signCode({ d: "K7Q-92X", e: now + 864e5, i: now, p: "plus" }, priv);
    const [, sig] = real.split(".");
    const longer = btoa(JSON.stringify({ d: "K7Q-92X", e: now + 1e12, i: now, p: "plus" })).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    expect(await verifyCode(`${longer}.${sig}`, "K7Q-92X", now, pub)).toEqual({ ok: false, reason: "bad" });
  });

  it("finds the code inside a WhatsApp message or a link", async () => {
    const { priv } = await keys();
    const code = await signCode({ d: "AAA-BBB", e: Date.now() + 864e5, i: 0, p: "plus" }, priv);
    expect(extractCode(`تم التفعيل 🎉 https://coody.app/unlock#${code} وشكرًا`)).toBe(code);
    expect(extractCode("مفيش كود هنا")).toBeNull();
  });

  it("device codes are short, readable, and normalise", () => {
    const d = newDeviceCode();
    expect(d).toMatch(/^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
    expect(d).not.toMatch(/[01OI]/);
    expect(normDevice("k7q 92x")).toBe("K7Q-92X");
  });
});
