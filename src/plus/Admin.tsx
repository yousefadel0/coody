// /admin: Youssef's private page (on HIS phone only) to issue Coody Plus codes and keep the subscriber list.
// It's useless without the private key, which is pasted once and stays in this browser.
// Everything is stored here (localStorage). Back it up to Drive every week.
import { useEffect, useMemo, useState } from "preact/hooks";
import { PLUS } from "./config";
import { PLUS_PUBLIC_KEY } from "./public-key";
import { normDevice, signCode, verifyCode } from "./codes";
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
}
interface Member {
  phone: string; // 2010xxxxxxxx
  name: string;
  notes: string;
  grants: Grant[];
}
interface Store {
  key?: JsonWebKey;
  members: Member[];
}

const KEY = "coody.admin.v1";
const DAY = 86_400_000;
const load = (): Store => {
  try {
    return { members: [], ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { members: [] };
  }
};
const save = (s: Store) => localStorage.setItem(KEY, JSON.stringify(s));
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

export default function Admin() {
  const [store, setStore] = useState<Store>(load);
  const [tab, setTab] = useState<"new" | "list" | "stats" | "backup">("new");
  const [form, setForm] = useState({ phone: "", name: "", device: "", months: 1, amount: PLUS.priceEGP, paid: false });
  const [made, setMade] = useState<{ message: string; phone: string } | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    document.title = "كودي · أدمن";
    const m = document.createElement("meta");
    m.name = "robots";
    m.content = "noindex,nofollow";
    document.head.append(m);
    return () => m.remove();
  }, []);
  const update = (s: Store) => {
    save(s);
    setStore(s);
  };

  /* ---------- first time: paste the private key ---------- */
  if (!store.key) return <KeySetup onKey={(key) => update({ ...store, key })} />;

  const issue = async () => {
    const phone = normPhone(form.phone);
    const device = normDevice(form.device);
    if (!/^20\d{10}$/.test(phone)) return toast("رقم الواتساب مش مظبوط");
    if (!/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(device)) return toast("كود الجهاز شكله XXX-XXX");
    if (!form.paid) return toast("علّم «الفلوس وصلت» الأول ✋");
    const now = Date.now();
    const existing = store.members.find((m) => m.phone === phone);
    // renewing on the same device continues from the current end date
    const sameDevice = existing?.grants.filter((g) => g.device === device && g.until > now).sort((a, b) => b.until - a.until)[0];
    const from = sameDevice ? sameDevice.until : now;
    const until = from + form.months * 30 * DAY;
    const code = await signCode({ d: device, e: until, i: now, p: "plus" }, store.key!);
    const grant: Grant = { device, months: form.months, amount: form.amount, at: now, until, code };
    const members = existing
      ? store.members.map((m) => (m.phone === phone ? { ...m, name: form.name || m.name, grants: [...m.grants, grant] } : m))
      : [{ phone, name: form.name, notes: "", grants: [grant] }, ...store.members];
    update({ ...store, members });
    const link = `${location.origin}/unlock#${code}`;
    const message = `تم تفعيل كودي بلس ✦ 🎉\nدوس على اللينك ده من نفس المتصفح اللي فاتح منه كودي:\n${link}\n\nلو اللينك مافتحش: افتح كودي ← كارت «كودي بلس ✦» في الرئيسية ← «عندي كود» والصق الكود ده:\n${code}\n\nاشتراكك شغال لحد ${fmt(until)} ☕`;
    setMade({ message, phone });
    setForm({ phone: "", name: "", device: "", months: 1, amount: PLUS.priceEGP, paid: false });
  };

  const list = useMemo(() => {
    const s = q.trim();
    return store.members
      .filter((m) => !s || m.phone.includes(normPhone(s) || s) || m.name.includes(s) || m.grants.some((g) => g.device.includes(s.toUpperCase())))
      .sort((a, b) => lastUntil(a) - lastUntil(b));
  }, [store, q]);

  const now = Date.now();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const stats = {
    active: store.members.filter((m) => statusOf(m) !== "expired").length,
    soon: store.members.filter((m) => statusOf(m) === "soon").length,
    total: store.members.length,
    income: store.members.flatMap((m) => m.grants).filter((g) => g.at >= monthStart).reduce((a, g) => a + g.amount, 0),
  };

  return (
    <div class="admin">
      <header class="admin-head">
        <h1 class="display">كودي بلس ✦ · أدمن</h1>
        <p>{stats.active} مشترك نشط · {stats.soon} قرّب يخلص</p>
      </header>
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
              <button class="btn btn--ok" onClick={() => window.open(`https://wa.me/${made.phone}?text=${encodeURIComponent(made.message)}`, "_blank")}>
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
                <input inputMode="tel" dir="ltr" placeholder="01012345678" value={form.phone} onInput={(e) => setForm({ ...form, phone: e.currentTarget.value })} />
              </label>
              <label>
                الاسم (اختياري)
                <input value={form.name} onInput={(e) => setForm({ ...form, name: e.currentTarget.value })} />
              </label>
              <label>
                كود الجهاز (من رسالته)
                <input dir="ltr" placeholder="K7Q-92X" value={form.device} onInput={(e) => setForm({ ...form, device: e.currentTarget.value })} />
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
                <input inputMode="numeric" dir="ltr" value={String(form.amount)} onInput={(e) => setForm({ ...form, amount: Number(e.currentTarget.value) || 0 })} />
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
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <textarea
                        placeholder="ملاحظات"
                        value={m.notes}
                        onInput={(e) => update({ ...store, members: store.members.map((x) => (x.phone === m.phone ? { ...x, notes: e.currentTarget.value } : x)) })}
                      />
                      <div class="admin-actions">
                        <button
                          class="btn btn--ok"
                          onClick={() => {
                            setForm({ phone: "0" + m.phone.slice(2), name: m.name, device: last.device, months: 1, amount: PLUS.priceEGP, paid: false });
                            setTab("new");
                          }}
                        >
                          جدّد شهر
                        </button>
                        <button
                          class="btn btn--paper"
                          onClick={() => {
                            setForm({ phone: "0" + m.phone.slice(2), name: m.name, device: "", months: 1, amount: 0, paid: false });
                            setTab("new");
                          }}
                        >
                          جهاز جديد
                        </button>
                        <a class="btn btn--paper" href={`https://wa.me/${m.phone}`} target="_blank" rel="noopener">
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
          <p>⚠️ كل البيانات دي محفوظة على الموبايل ده بس. نزّل نسخة كل أسبوع واحفظها على درايف.</p>
          <button class="btn btn--ok" onClick={() => downloadFile(new File([JSON.stringify({ members: store.members }, null, 1)], `coody-plus-backup-${fmt(Date.now()).replace(/\//g, "-")}.json`, { type: "application/json" }))}>
            نزّل نسخة (JSON)
          </button>
          <button
            class="btn btn--paper"
            onClick={() => {
              const rows = [["الرقم", "الاسم", "الحالة", "لحد", "عدد التفعيلات", "إجمالي المدفوع", "ملاحظات"], ...store.members.map((m) => ["0" + m.phone.slice(2), m.name, STATUS[statusOf(m)], fmt(lastUntil(m)), String(m.grants.length), String(m.grants.reduce((a, g) => a + g.amount, 0)), m.notes.replace(/[\n,]/g, " ")])];
              downloadFile(new File(["﻿" + rows.map((r) => r.join(",")).join("\r\n")], "coody-plus-members.csv", { type: "text/csv" }));
            }}
          >
            نزّل شيت إكسيل (CSV)
          </button>
          <label class="btn btn--ghost">
            رجّع من نسخة
            <input
              type="file"
              accept=".json"
              class="sr-only"
              onChange={async (e) => {
                const f = e.currentTarget.files?.[0];
                if (!f) return;
                try {
                  const data = JSON.parse(await f.text());
                  if (!Array.isArray(data.members)) throw 0;
                  if (!confirm(`هترجّع ${data.members.length} مشترك مكان اللي موجودين. متأكد؟`)) return;
                  update({ ...store, members: data.members });
                  toast("اترجّعت ✅");
                } catch {
                  toast("الملف ده مش نسخة من الأدمن");
                }
              }}
            />
          </label>
        </section>
      )}
    </div>
  );
}

/** Paste the private key once; we check it matches the app's public key before saving. */
function KeySetup({ onKey }: { onKey: (k: JsonWebKey) => void }) {
  const [txt, setTxt] = useState("");
  const [err, setErr] = useState("");
  return (
    <div class="admin">
      <section class="admin-card">
        <h1 class="display">🔐 أول مرة: المفتاح السري</h1>
        <p>افتح الملف <code>.secrets/plus-private-key.json</code> على اللاب، انسخ كل اللي فيه، والصقه هنا. هيتحفظ على الموبايل ده بس.</p>
        <textarea dir="ltr" rows={6} value={txt} onInput={(e) => setTxt(e.currentTarget.value)} placeholder='{"kty":"EC",...}' />
        {err && <p class="plus-err">⚠️ {err}</p>}
        <button
          class="btn btn--giant"
          onClick={async () => {
            try {
              const key = JSON.parse(txt) as JsonWebKey;
              const test = await signCode({ d: "TST-TST", e: Date.now() + DAY, i: Date.now(), p: "plus" }, key);
              const ok = await verifyCode(test, "TST-TST", Date.now(), PLUS_PUBLIC_KEY);
              if (!ok.ok) throw new Error("mismatch");
              onKey(key);
            } catch {
              setErr("ده مش المفتاح الصح، أو مش متطابق مع الموقع.");
            }
          }}
        >
          احفظ المفتاح
        </button>
      </section>
    </div>
  );
}
