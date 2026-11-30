// /admin: Youssef's private page (on his laptop) to issue Coody Plus codes and keep the subscriber list.
// Security:
//  - The private key AND the subscriber list are stored ENCRYPTED with Youssef's password (see vault.ts).
//  - After unlocking, the key lives only in memory as a non-extractable key, and the page locks itself
//    after 15 idle minutes or with the lock button.
//  - Too many wrong passwords → a wait, which grows.
//  - Activation links always point at the live site, wherever this page is opened.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { PLUS } from "./config";
import { PLUS_PUBLIC_KEY } from "./public-key";
import { normDevice, signCode, verifyCode } from "./codes";
import { createVault, openBackup, seal, sealBackup, unlockVault, type Backup, type Session, type Vault } from "./vault";
import { copyText, downloadFile } from "../lib/share";
import { toast } from "../lib/toast";
import "./admin.css";

interface Grant {
  device: string;
  months: number;
  amount: number;
  at: number; // when issued
  until: number;
  code: string;
  ref?: string; // InstaPay transaction number: one transfer = one activation
}
interface Member {
  phone: string; // 2010xxxxxxxx
  name: string;
  notes: string;
  grants: Grant[];
}

const VAULT_KEY = "coody.admin.vault.v1";
const OLD_KEY = "coody.admin.v1"; // early test format (unencrypted): removed once a vault exists
const FAILS_KEY = "coody.admin.fails";
const DAY = 86_400_000;
const IDLE_MS = 15 * 60_000;
const MIN_PASSWORD = 10;
const SITE = __SITE__;
const SITE_HOST = new URL(SITE).host;

const readVault = (): Vault | null => {
  try {
    const v = JSON.parse(localStorage.getItem(VAULT_KEY) || "null");
    return v?.v === 1 ? v : null;
  } catch {
    return null;
  }
};
const writeVault = (v: Vault) => localStorage.setItem(VAULT_KEY, JSON.stringify(v));

/** 01012345678 / +20 10 1234 5678 / 201012345678 -> 201012345678 */
export const normPhone = (p: string) => {
  const d = p.replace(/[^\d]/g, "").replace(/^00/, "");
  if (d.startsWith("20")) return d;
  if (d.startsWith("0")) return "2" + d;
  return d;
};
const fmt = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};
const lastUntil = (m: Member) => Math.max(0, ...m.grants.map((g) => g.until));
const statusOf = (m: Member, now = Date.now()) => {
  const u = lastUntil(m);
  if (u < now) return "expired";
  if (u - now <= PLUS.remindDays * DAY) return "soon";
  return "active";
};
const STATUS = { active: "● نشط", soon: "● قرّب يخلص", expired: "● خلص" };

/** Backups are checked field by field before they replace anything. */
function validMembers(x: unknown): x is Member[] {
  const str = (v: unknown, max: number) => typeof v === "string" && v.length <= max;
  const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  return (
    Array.isArray(x) &&
    x.every(
      (m) =>
        m &&
        /^20\d{10}$/.test(m.phone) &&
        str(m.name, 80) &&
        str(m.notes, 2000) &&
        Array.isArray(m.grants) &&
        m.grants.every((g: Grant) => g && str(g.device, 7) && num(g.months) && num(g.amount) && num(g.at) && num(g.until) && str(g.code, 400) && (g.ref === undefined || str(g.ref, 40))),
    )
  );
}

/* ---------------- wrong-password brake (survives reloads) ---------------- */
function readFails(): { n: number; until: number } {
  try {
    return { n: 0, until: 0, ...JSON.parse(localStorage.getItem(FAILS_KEY) || "{}") };
  } catch {
    return { n: 0, until: 0 };
  }
}
function noteFail() {
  const f = readFails();
  const n = f.n + 1;
  // 3 free tries, then 30s, 60s, 2m, 4m … up to an hour
  const wait = n < 3 ? 0 : Math.min(3600_000, 30_000 * 2 ** (n - 3));
  localStorage.setItem(FAILS_KEY, JSON.stringify({ n, until: Date.now() + wait }));
}

export default function Admin() {
  const [vault, setVault] = useState<Vault | null>(readVault);
  const [session, setSession] = useState<Session | null>(null);
  const [members, setMembers] = useState<Member[]>([]);

  useEffect(() => {
    document.title = "كودي · أدمن";
    const m = document.createElement("meta");
    m.name = "robots";
    m.content = "noindex,nofollow";
    document.head.append(m);
    return () => m.remove();
  }, []);

  // lock after 15 idle minutes
  useEffect(() => {
    if (!session) return;
    let t = setTimeout(lock, IDLE_MS);
    const poke = () => {
      clearTimeout(t);
      t = setTimeout(lock, IDLE_MS);
    };
    const evs = ["pointerdown", "keydown", "scroll"] as const;
    evs.forEach((e) => addEventListener(e, poke, { passive: true }));
    return () => (clearTimeout(t), evs.forEach((e) => removeEventListener(e, poke)));
  }, [session]);

  function lock() {
    setSession(null);
    setMembers([]);
  }

  /** every change is encrypted and saved right away */
  const save = async (next: Member[]) => {
    if (!session || !vault) return;
    const v = { ...vault, data: await seal(session.aes, next) };
    writeVault(v);
    setVault(v);
    setMembers(next);
  };

  if (!vault)
    return (
      <Setup
        onDone={(v, s, m) => {
          writeVault(v);
          localStorage.removeItem(OLD_KEY);
          setVault(v);
          setSession(s);
          setMembers(m);
        }}
      />
    );
  if (!session)
    return (
      <Locked
        vault={vault}
        onOpen={(s, m) => {
          setSession(s);
          setMembers(m);
        }}
        onReset={() => setVault(null)}
      />
    );
  return <Panel session={session} vault={vault} members={members} save={save} onLock={lock} />;
}

/* ============================== first time ============================== */
function Setup({ onDone }: { onDone: (v: Vault, s: Session, m: Member[]) => void }) {
  const [key, setKey] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div class="admin">
      <section class="admin-card">
        <h1 class="display">🔐 أول مرة: المفتاح والباسوورد</h1>
        <p>
          1. افتح الملف <code>.secrets/plus-private-key.json</code> على اللاب، انسخ كل اللي فيه، والصقه هنا.
        </p>
        <textarea dir="ltr" rows={5} value={key} onInput={(e) => setKey(e.currentTarget.value)} placeholder='{"kty":"EC",...}' autoComplete="off" spellcheck={false} />
        <p>2. اختار باسوورد للأدمن ({MIN_PASSWORD} حروف على الأقل). المفتاح وقايمة المشتركين هيتشفّروا بيه.</p>
        <input type="password" dir="ltr" placeholder="الباسوورد" value={pw} onInput={(e) => setPw(e.currentTarget.value)} autoComplete="new-password" />
        <input type="password" dir="ltr" placeholder="الباسوورد تاني" value={pw2} onInput={(e) => setPw2(e.currentTarget.value)} autoComplete="new-password" />
        <p class="admin-warn">⚠️ احفظ الباسوورد في مكان آمن. لو نسيته، قايمة المشتركين المتشفّرة مش هتتفتح تاني (اشتراكاتهم نفسها هتفضل شغالة عادي).</p>
        {err && <p class="plus-err">⚠️ {err}</p>}
        <button
          class="btn btn--giant"
          disabled={busy}
          onClick={async () => {
            setErr("");
            if (pw.length < MIN_PASSWORD) return setErr(`الباسوورد لازم ${MIN_PASSWORD} حروف على الأقل`);
            if (pw !== pw2) return setErr("الباسووردين مش زي بعض");
            setBusy(true);
            try {
              const jwk = JSON.parse(key) as JsonWebKey;
              if (jwk.kty !== "EC" || !jwk.d) throw new Error("not private");
              const test = await signCode({ d: "TST-TST", e: Date.now() + DAY, i: Date.now(), p: "plus" }, jwk);
              const ok = await verifyCode(test, "TST-TST", Date.now(), PLUS_PUBLIC_KEY);
              if (!ok.ok) throw new Error("mismatch");
              const { vault, session } = await createVault(pw, jwk, []);
              setKey("");
              setPw("");
              setPw2("");
              onDone(vault, session, []);
            } catch {
              setErr("ده مش المفتاح الصح، أو مش متطابق مع الموقع.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "بيتشفّر…" : "اقفل وابدأ"}
        </button>
      </section>
    </div>
  );
}

/* ============================== locked ============================== */
function Locked({ vault, onOpen, onReset }: { vault: Vault; onOpen: (s: Session, m: Member[]) => void; onReset: () => void }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const input = useRef<HTMLInputElement>(null);
  const fails = readFails();
  const waitS = Math.ceil((fails.until - now) / 1000);
  useEffect(() => {
    input.current?.focus();
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div class="admin">
      <form
        class="admin-card"
        onSubmit={async (e) => {
          e.preventDefault();
          if (waitS > 0 || busy) return;
          setBusy(true);
          setErr("");
          try {
            const { session, data } = await unlockVault<Member[]>(vault, pw);
            localStorage.removeItem(FAILS_KEY);
            setPw("");
            onOpen(session, data);
          } catch {
            noteFail();
            setErr("الباسوورد غلط");
            setNow(Date.now());
          } finally {
            setBusy(false);
          }
        }}
      >
        <h1 class="display">🔒 الأدمن مقفول</h1>
        <input ref={input} type="password" dir="ltr" placeholder="الباسوورد" value={pw} onInput={(e) => setPw(e.currentTarget.value)} autoComplete="current-password" />
        {err && <p class="plus-err">⚠️ {err}</p>}
        {waitS > 0 && <p class="plus-err">⏳ استنى {waitS} ثانية قبل ما تجرّب تاني</p>}
        <button class="btn btn--giant" type="submit" disabled={busy || waitS > 0 || !pw}>
          {busy ? "بيفتح…" : "افتح"}
        </button>
        <button
          type="button"
          class="link-btn"
          onClick={() => {
            if (confirm("هتحط المفتاح وباسوورد جديد. قايمة المشتركين اللي على اللاب هتتمسح (رجّعها بعدين من نسخة احتياطية بالباسوورد القديم). متأكد؟")) {
              localStorage.removeItem(VAULT_KEY);
              localStorage.removeItem(FAILS_KEY);
              onReset();
            }
          }}
        >
          نسيت الباسوورد؟
        </button>
      </form>
    </div>
  );
}

/* ============================== the panel ============================== */
function Panel({ session, members, save, onLock }: { session: Session; vault: Vault; members: Member[]; save: (m: Member[]) => Promise<void>; onLock: () => void }) {
  const [tab, setTab] = useState<"new" | "list" | "stats" | "backup">("new");
  const [form, setForm] = useState({ phone: "", name: "", device: "", months: 1, amount: PLUS.priceEGP, ref: "", paid: false });
  const [made, setMade] = useState<{ message: string; phone: string } | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const [oldPw, setOldPw] = useState("");
  const offSite = location.host !== SITE_HOST;

  const issue = async () => {
    const phone = normPhone(form.phone);
    const device = normDevice(form.device);
    if (!/^20\d{10}$/.test(phone)) return toast("رقم الواتساب مش مظبوط");
    if (!/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(device)) return toast("كود الجهاز شكله XXX-XXX");
    if (!form.paid) return toast("علّم «الفلوس وصلت» الأول ✋");
    if (form.months < 1 || form.months > 12) return toast("المدة من شهر لـ 12 شهر");
    const ref = form.ref.replace(/\s+/g, "").toUpperCase();
    if (ref.length < 4 || ref.length > 40) return toast("اكتب رقم العملية من إشعار إنستاباي");
    const used = members.find((m) => m.grants.some((g) => g.ref === ref));
    if (used) return toast(`⛔ رقم العملية ده اتفعّل بيه قبل كده (${used.name || "0" + used.phone.slice(2)}). نفس التحويل مايتفعّلش مرتين.`);
    if (form.amount < form.months * PLUS.priceEGP && !confirm(`المبلغ ${form.amount} جنيه أقل من ${form.months * PLUS.priceEGP}. تكمّل برضه؟`)) return;
    const now = Date.now();
    const existing = members.find((m) => m.phone === phone);
    // renewing on the same device continues from the current end date
    const sameDevice = existing?.grants.filter((g) => g.device === device && g.until > now).sort((a, b) => b.until - a.until)[0];
    const from = sameDevice ? sameDevice.until : now;
    const until = from + form.months * 30 * DAY;
    const code = await signCode({ d: device, e: until, i: now, p: "plus" }, session.sign);
    const grant: Grant = { device, months: form.months, amount: form.amount, at: now, until, code, ref };
    const name = form.name.trim().slice(0, 80);
    const next = existing
      ? members.map((m) => (m.phone === phone ? { ...m, name: name || m.name, grants: [...m.grants, grant] } : m))
      : [{ phone, name, notes: "", grants: [grant] }, ...members];
    await save(next);
    const link = `${SITE}/unlock#${code}`;
    const message = `تم تفعيل كودي بلس ✦ 🎉\nدوس على اللينك ده من نفس المتصفح اللي فاتح منه كودي:\n${link}\n\nلو اللينك مافتحش: افتح كودي ← كارت «كودي بلس ✦» في الرئيسية ← «عندي كود» والصق الكود ده:\n${code}\n\nاشتراكك شغال لحد ${fmt(until)} ☕`;
    setMade({ message, phone });
    setForm({ phone: "", name: "", device: "", months: 1, amount: PLUS.priceEGP, ref: "", paid: false });
  };

  const list = useMemo(() => {
    const s = q.trim();
    return members
      .filter((m) => !s || m.phone.includes(normPhone(s) || s) || m.name.includes(s) || m.grants.some((g) => g.device.includes(s.toUpperCase())))
      .sort((a, b) => lastUntil(a) - lastUntil(b));
  }, [members, q]);

  const restore = async (b: Backup, password?: string) => {
    try {
      const data = await openBackup<unknown>(b, session, password);
      if (!validMembers(data)) throw new Error("shape");
      if (!confirm(`هترجّع ${data.length} مشترك مكان اللي موجودين. متأكد؟`)) return;
      await save(data);
      setPending(null);
      setOldPw("");
      toast("اترجّعت ✅");
    } catch {
      if (b.salt !== session.salt && !password) setPending(b);
      else toast("الباسوورد غلط، أو الملف مش نسخة من الأدمن");
    }
  };

  const now = Date.now();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const stats = {
    active: members.filter((m) => statusOf(m) !== "expired").length,
    soon: members.filter((m) => statusOf(m) === "soon").length,
    total: members.length,
    income: members.flatMap((m) => m.grants).filter((g) => g.at >= monthStart).reduce((a, g) => a + g.amount, 0),
  };

  return (
    <div class="admin">
      <header class="admin-head">
        <div>
          <h1 class="display">كودي بلس ✦ · أدمن</h1>
          <p>
            {stats.active} مشترك نشط · {stats.soon} قرّب يخلص
          </p>
        </div>
        <button class="chip" onClick={onLock}>
          🔒 اقفل
        </button>
      </header>
      {offSite && (
        <p class="admin-warn">
          ⚠️ إنت فاتح الأدمن من <b dir="ltr">{location.host}</b> مش من <b dir="ltr">{SITE_HOST}</b>. اللينكات هتشتغل عادي، بس القايمة هنا منفصلة عن قايمة الموقع الأساسي.
        </p>
      )}
      <nav class="admin-tabs">
        {(
          [
            ["new", "تفعيل جديد"],
            ["list", "المشتركين"],
            ["stats", "الأرقام"],
            ["backup", "نسخة احتياطية"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} class={tab === id ? "on" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === "new" && (
        <section class="admin-card">
          {made ? (
            <div class="admin-made">
              <h2>✅ اللينك جاهز</h2>
              <pre>{made.message}</pre>
              <button class="btn btn--ok" onClick={() => window.open(`https://wa.me/${made.phone}?text=${encodeURIComponent(made.message)}`, "_blank", "noopener")}>
                ابعت على الواتساب
              </button>
              <button
                class="btn btn--paper"
                onClick={async () => {
                  if (await copyText(made.message)) toast("اتنسخت ✅");
                }}
              >
                انسخ الرسالة
              </button>
              <button class="btn btn--ghost" onClick={() => setMade(null)}>
                + تفعيل تاني
              </button>
            </div>
          ) : (
            <form
              class="admin-form"
              onSubmit={(e) => {
                e.preventDefault();
                issue();
              }}
            >
              <label>
                رقم الواتساب
                <input inputMode="tel" dir="ltr" placeholder="01012345678" maxLength={20} value={form.phone} onInput={(e) => setForm({ ...form, phone: e.currentTarget.value })} />
              </label>
              <label>
                الاسم (اختياري)
                <input maxLength={80} value={form.name} onInput={(e) => setForm({ ...form, name: e.currentTarget.value })} />
              </label>
              <label>
                كود الجهاز (من رسالته)
                <input dir="ltr" placeholder="K7Q-92X" maxLength={10} value={form.device} onInput={(e) => setForm({ ...form, device: e.currentTarget.value })} />
              </label>
              <div class="admin-row">
                {[1, 2, 3].map((m) => (
                  <button type="button" key={m} class={form.months === m ? "on" : ""} onClick={() => setForm({ ...form, months: m, amount: m * PLUS.priceEGP })}>
                    {m === 1 ? "شهر" : m === 2 ? "شهرين" : "3 شهور"}
                  </button>
                ))}
              </div>
              <label>
                المبلغ اللي وصل (جنيه)
                <input inputMode="numeric" dir="ltr" value={String(form.amount)} onInput={(e) => setForm({ ...form, amount: Math.max(0, Number(e.currentTarget.value) || 0) })} />
              </label>
              <label>
                رقم العملية في إنستاباي (من إشعار التحويل)
                <input dir="ltr" maxLength={40} placeholder="مثلاً 123456789" value={form.ref} onInput={(e) => setForm({ ...form, ref: e.currentTarget.value })} />
              </label>
              <label class="admin-check">
                <input type="checkbox" checked={form.paid} onChange={(e) => setForm({ ...form, paid: e.currentTarget.checked })} />
                اتأكدت إن الفلوس وصلت في إنستاباي (مش من الصورة بس)
              </label>
              <button class="btn btn--giant" type="submit">
                اعمل لينك التفعيل
              </button>
            </form>
          )}
        </section>
      )}

      {tab === "list" && (
        <section class="admin-card">
          <input class="admin-search" placeholder="دوّر برقم أو اسم أو كود جهاز" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
          {list.length === 0 && <p>لسه مفيش مشتركين.</p>}
          <ul class="admin-list">
            {list.map((m) => {
              const st = statusOf(m, now);
              const last = m.grants[m.grants.length - 1];
              return (
                <li key={m.phone} class={`st-${st}`}>
                  <button class="admin-row-head" onClick={() => setOpen(open === m.phone ? null : m.phone)}>
                    <b>{m.name || "—"}</b>
                    <span dir="ltr">0{m.phone.slice(2)}</span>
                    <em>{STATUS[st]}</em>
                    <small>لحد {fmt(lastUntil(m))}</small>
                  </button>
                  {open === m.phone && (
                    <div class="admin-detail">
                      <table>
                        <thead>
                          <tr>
                            <th>التاريخ</th>
                            <th>المدة</th>
                            <th>الجهاز</th>
                            <th>المبلغ</th>
                            <th>لحد</th>
                            <th>رقم العملية</th>
                          </tr>
                        </thead>
                        <tbody>
                          {m.grants.map((g, i) => (
                            <tr key={i}>
                              <td>{fmt(g.at)}</td>
                              <td>{g.months} ش</td>
                              <td dir="ltr">{g.device}</td>
                              <td>{g.amount}</td>
                              <td>{fmt(g.until)}</td>
                              <td dir="ltr">{g.ref ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <textarea
                        placeholder="ملاحظات"
                        maxLength={2000}
                        value={m.notes}
                        onChange={(e) => save(members.map((x) => (x.phone === m.phone ? { ...x, notes: e.currentTarget.value } : x)))}
                      />
                      <div class="admin-actions">
                        <button
                          class="btn btn--ok"
                          onClick={() => {
                            setForm({ phone: "0" + m.phone.slice(2), name: m.name, device: last.device, months: 1, amount: PLUS.priceEGP, ref: "", paid: false });
                            setTab("new");
                          }}
                        >
                          جدّد شهر
                        </button>
                        <button
                          class="btn btn--paper"
                          onClick={() => {
                            setForm({ phone: "0" + m.phone.slice(2), name: m.name, device: "", months: 1, amount: 0, ref: "", paid: false });
                            setTab("new");
                          }}
                        >
                          جهاز جديد
                        </button>
                        <a class="btn btn--paper" href={`https://wa.me/${m.phone}`} target="_blank" rel="noopener noreferrer">
                          واتساب
                        </a>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === "stats" && (
        <section class="admin-card admin-stats">
          <div>
            <b>{stats.active}</b>
            <span>مشترك نشط</span>
          </div>
          <div>
            <b>{stats.soon}</b>
            <span>هيخلصوا خلال {PLUS.remindDays} أيام</span>
          </div>
          <div>
            <b>{stats.income.toLocaleString("en-US")}</b>
            <span>جنيه دخل الشهر ده</span>
          </div>
          <div>
            <b>{stats.total}</b>
            <span>كل المشتركين من الأول</span>
          </div>
        </section>
      )}

      {tab === "backup" && (
        <section class="admin-card admin-backup">
          <p>💾 القايمة محفوظة متشفّرة على اللاب ده بس. نزّل نسخة كل أسبوع واحفظها على درايف. النسخة متشفّرة بنفس الباسوورد.</p>
          <button
            class="btn btn--ok"
            onClick={async () => {
              const b = await sealBackup(session, members);
              downloadFile(new File([JSON.stringify(b)], `coody-plus-backup-${fmt(Date.now()).replace(/\//g, "-")}.json`, { type: "application/json" }));
            }}
          >
            نزّل نسخة متشفّرة
          </button>
          <button
            class="btn btn--paper"
            onClick={() => {
              if (!confirm("الشيت ده مش متشفّر وفيه أرقام المشتركين. افتحه على اللاب وامسحه بعدها، وماترفعوش في أي حتة. تكمّل؟")) return;
              // a leading = + - @ would run as a formula in Excel, so it's neutralized
              const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
              const rows = [
                ["الرقم", "الاسم", "الحالة", "لحد", "عدد التفعيلات", "إجمالي المدفوع", "ملاحظات"],
                ...members.map((m) => ["0" + m.phone.slice(2), m.name, STATUS[statusOf(m)], fmt(lastUntil(m)), String(m.grants.length), String(m.grants.reduce((a, g) => a + g.amount, 0)), m.notes]),
              ];
              downloadFile(new File(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], "coody-plus-members.csv", { type: "text/csv" }));
            }}
          >
            نزّل شيت إكسيل (مش متشفّر)
          </button>
          <label class="btn btn--ghost">
            رجّع من نسخة
            <input
              type="file"
              accept=".json"
              class="sr-only"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (!f) return;
                if (f.size > 5_000_000) return toast("الملف ده كبير على إنه نسخة من الأدمن");
                try {
                  const b = JSON.parse(await f.text()) as Backup;
                  if (b?.coodyBackup !== 1 || typeof b.salt !== "string" || !b.data?.ct) throw new Error("not a backup");
                  await restore(b);
                } catch {
                  toast("الملف ده مش نسخة من الأدمن");
                }
              }}
            />
          </label>
          {pending && (
            <form
              class="plus-code"
              onSubmit={(e) => {
                e.preventDefault();
                restore(pending, oldPw);
              }}
            >
              <label>النسخة دي معمولة بباسوورد قديم. اكتبه:</label>
              <div>
                <input type="password" dir="ltr" value={oldPw} onInput={(e) => setOldPw(e.currentTarget.value)} autoComplete="off" />
                <button class="btn" type="submit" disabled={!oldPw}>
                  افتح
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
