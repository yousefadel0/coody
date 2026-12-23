// كودي بلس sheet: the offer (InstaPay → WhatsApp → activation link) for guests,
// and "حسابي" (status, renewal, weekly usage, device code) for subscribers.
import { useEffect, useState } from "preact/hooks";
import { ar, t } from "../strings/ar";
import { hostLines } from "../strings/host-lines.ar";
import { PLUS } from "./config";
import { activate, deviceCode, freeLeft, nextFreeAt, onOpenPlus, usageSummary, usePlus, usesThisMonth, type GateReason } from "./state";
import { duo } from "../duo/store";
import { HostPic } from "../duo/Duo";
import { copyText } from "../lib/share";
import { toast } from "../lib/toast";
import { track } from "../lib/analytics";
import { confetti } from "../lib/fx";
import { findTool } from "../tools";

const P = ar.plus;
const fmtDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};
const waLink = (text: string) => `https://wa.me/${PLUS.whatsapp}?text=${encodeURIComponent(text)}`;

export function PlusSheet() {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<GateReason | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [months, setMonths] = useState(PLUS.plans[0].months);
  const plus = usePlus();
  const device = deviceCode();

  useEffect(
    () =>
      onOpenPlus((r) => {
        setReason(r);
        setErr("");
        setOpen(true);
        track("install_click", { plus: r ? r.kind : "open" }); // counts only
        if (r?.kind === "weekly" || r?.kind === "size") duo.dialogue(hostLines.plus.limit);
      }),
    [],
  );
  useEffect(() => {
    if (!open) return;
    document.documentElement.style.overflow = "hidden";
    return () => void (document.documentElement.style.overflow = "");
  }, [open]);

  if (!open) return null;
  const close = () => setOpen(false);
  const plan = PLUS.plans.find((p) => p.months === months) ?? PLUS.plans[0];
  const period = P.periods[String(plan.months) as keyof typeof P.periods];

  const tryCode = async (text: string) => {
    const r = await activate(text);
    if (r.ok) {
      confetti(90);
      duo.dialogue(hostLines.plus.welcome);
      toast(P.activeTitle);
      setCode("");
      setErr("");
    } else setErr(r.reason === "device" ? P.device_mismatch : r.reason === "expired" ? P.expired : P.bad);
  };

  const why =
    reason?.kind === "weekly"
      ? t(P.weekly, { tool: findTool(reason.tool)?.titleAr ?? "", max: PLUS.weeklyFree, date: fmtDate(nextFreeAt(reason.tool) ?? Date.now()) })
      : reason?.kind === "size"
        ? t(P.size, { limit: reason.limit, what: reason.what })
        : reason?.kind === "monthly"
          ? t(P.monthly, { tool: findTool(reason.tool)?.titleAr ?? "", max: reason.limit })
          : reason?.kind === "perk"
            ? t(P.perk, { what: reason.what })
            : null;

  return (
    <div class="plus-sheet" role="dialog" aria-modal="true" aria-label={P.title} onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="plus-card">
        <button class="plus-x" aria-label={P.close} onClick={close}>
          ×
        </button>
        <div class="plus-head">
          <div class="plus-host" style={{ "--duo": "112px" }}>
            <HostPic pose={plus.active ? "sipping" : "pointing"} eager />
          </div>
          <div>
            <h2 class="display plus-title">{plus.active ? P.activeTitle : P.title}</h2>
            <p class="plus-pitch">{plus.active ? t(P.activeUntil, { date: fmtDate(plus.until!) }) : P.pitch}</p>
          </div>
        </div>

        {why && <p class="plus-why">☕ {why}</p>}

        {!plus.active && (
          <>
            <ul class="plus-perks">
              {P.perks.map((x) => (
                <li key={x}>✦ {x}</li>
              ))}
            </ul>
          </>
        )}

        {plus.active && plus.daysLeft !== undefined && plus.daysLeft <= PLUS.remindDays && <p class="plus-why">⏳ {t(P.renewSoon, { n: plus.daysLeft })}</p>}

        {/* how to pay / renew */}
        {(!plus.active || (plus.daysLeft ?? 99) <= PLUS.remindDays) && (
          <div class="plus-steps">
            <div class="plus-plans" role="radiogroup" aria-label={P.plansLabel}>
              {PLUS.plans.map((p) => {
                const save = p.months * PLUS.priceEGP - p.price;
                return (
                  <button type="button" role="radio" key={p.months} aria-checked={p.months === plan.months} class={`plus-plan ${p.best ? "is-best" : ""}`} onClick={() => setMonths(p.months)}>
                    {p.best && <em>{P.best}</em>}
                    <span>{P.periods[String(p.months) as keyof typeof P.periods]}</span>
                    <b class="display">
                      {p.price} <small>{P.egp}</small>
                    </b>
                    <i>{save > 0 ? t(P.save, { per: Math.round(p.price / p.months), n: save }) : P.priceSub}</i>
                  </button>
                );
              })}
            </div>
            <h3>{P.stepsTitle}</h3>
            <div class="plus-step">
              <span class="plus-n">1</span>
              <span>{t(P.step1, { price: plan.price, handle: PLUS.instapayHandle })}</span>
              <a class="btn btn--sun plus-btn" href={PLUS.instapayLink} target="_blank" rel="noopener" onClick={() => track("share_click", { what: "instapay" })}>
                {P.step1Btn}
              </a>
            </div>
            <div class="plus-step">
              <span class="plus-n">2</span>
              <span>{P.step2}</span>
              <a
                class="btn btn--ok plus-btn"
                href={waLink(t(plus.active ? P.waRenew : P.waMsg, { price: plan.price, period, device }))}
                target="_blank"
                rel="noopener"
                onClick={() => track("share_click", { what: "plus-whatsapp" })}
              >
                {P.step2Btn}
              </a>
            </div>
            <div class="plus-step">
              <span class="plus-n">3</span>
              <span>{t(P.step3, { hours: PLUS.replyHours })}</span>
            </div>
            <p class="plus-note">💡 {P.sameBrowser}</p>
            <p class="plus-safety">{t(P.safety, { handle: PLUS.instapayHandle, phone: "0" + PLUS.whatsapp.slice(2) })}</p>
          </div>
        )}

        {/* account */}
        <div class="plus-account">
          <div class="plus-device">
            <span>{P.device}</span>
            <b dir="ltr">{device}</b>
            <button
              class="chip"
              onClick={async () => {
                if (await copyText(device)) toast(P.copied);
              }}
            >
              {P.copy}
            </button>
          </div>
          <h4>{P.usageTitle}</h4>
          <ul class="plus-usage">
            {Object.entries(PLUS.monthlyFree).map(([tool, max]) => {
              const uses = usesThisMonth(tool);
              return (
                <li key={tool}>
                  <span>{findTool(tool)?.titleAr}</span>
                  <b>{plus.active ? P.unlimited : t(P.usageMonth, { n: Math.min(uses, max), max })}</b>
                  {!plus.active && <i style={{ "--f": Math.min(1, uses / max) }} class={uses >= max ? "is-out" : ""} />}
                </li>
              );
            })}
            {usageSummary().map(({ tool, uses }) => {
              const tl = findTool(tool);
              if (!tl) return null;
              return (
                <li key={tool}>
                  <span>{tl.titleAr}</span>
                  <b>{plus.active ? P.unlimited : t(P.usageLine, { n: uses, max: PLUS.weeklyFree })}</b>
                  {!plus.active && <i style={{ "--f": Math.min(1, uses / PLUS.weeklyFree) }} class={freeLeft(tool) === 0 ? "is-out" : ""} />}
                </li>
              );
            })}
          </ul>
        </div>

        {/* paste a code (if the link opened in another browser) */}
        <form
          class="plus-code"
          onSubmit={(e) => {
            e.preventDefault();
            tryCode(code);
          }}
        >
          <label>{P.haveCode}</label>
          <div>
            <input type="text" dir="ltr" value={code} placeholder={P.codePh} onInput={(e) => setCode(e.currentTarget.value)} />
            <button class="btn" type="submit" disabled={!code.trim()}>
              {P.activate}
            </button>
          </div>
          {err && <p class="plus-err">⚠️ {err}</p>}
        </form>
      </div>
    </div>
  );
}

/** /unlock#CODE: the link from WhatsApp. Activates on this browser, then goes home. */
export async function handleUnlockLink(): Promise<boolean> {
  if (location.pathname !== "/unlock") return false;
  const text = decodeURIComponent(location.hash.slice(1));
  history.replaceState(null, "", "/");
  const r = await activate(text);
  setTimeout(() => {
    if (r.ok) {
      confetti(100);
      duo.dialogue(hostLines.plus.welcome);
    } else {
      window.dispatchEvent(new CustomEvent("coody:plus", { detail: null }));
      toast(r.reason === "device" ? P.device_mismatch : r.reason === "expired" ? P.expired : P.bad);
    }
  }, 900);
  return true;
}
