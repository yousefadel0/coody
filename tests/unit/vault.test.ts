import { describe, expect, it } from "vitest";
import { createVault, openBackup, sealBackup, unlockVault } from "../../src/plus/vault";
import { signCode, verifyCode } from "../../src/plus/codes";

const ITER = 1000; // fast for tests; the real vault uses 600k
async function keys() {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { priv: await crypto.subtle.exportKey("jwk", k.privateKey), pub: await crypto.subtle.exportKey("jwk", k.publicKey) };
}

describe("admin vault", () => {
  it("stores nothing readable: no key, no phone numbers", async () => {
    const { priv } = await keys();
    const { vault } = await createVault("correct horse battery", priv, [{ phone: "201012345678" }], ITER);
    const raw = JSON.stringify(vault);
    expect(raw).not.toContain(priv.d!);
    expect(raw).not.toContain("201012345678");
  });

  it("opens only with the right password, and the unlocked key signs valid codes but can't be read out", async () => {
    const { priv, pub } = await keys();
    const { vault } = await createVault("correct horse battery", priv, ["x"], ITER);
    await expect(unlockVault(vault, "wrong password!!")).rejects.toBeTruthy();
    const { session, data } = await unlockVault<string[]>(vault, "correct horse battery");
    expect(data).toEqual(["x"]);
    await expect(crypto.subtle.exportKey("jwk", session.sign)).rejects.toBeTruthy();
    const now = Date.now();
    const code = await signCode({ d: "K7Q-92X", e: now + 864e5, i: now, p: "plus" }, session.sign);
    expect(await verifyCode(code, "K7Q-92X", now, pub)).toMatchObject({ ok: true });
  });

  it("backups are encrypted and open later, even after a password change", async () => {
    const { priv } = await keys();
    const a = await createVault("first password!", priv, [], ITER);
    const backup = await sealBackup(a.session, [{ phone: "201099999999" }]);
    expect(JSON.stringify(backup)).not.toContain("201099999999");
    expect(await openBackup(backup, a.session)).toEqual([{ phone: "201099999999" }]);
    const b = await createVault("second password", priv, [], ITER);
    await expect(openBackup(backup, b.session, "nope")).rejects.toBeTruthy();
    expect(await openBackup(backup, b.session, "first password!")).toEqual([{ phone: "201099999999" }]);
  });
});
