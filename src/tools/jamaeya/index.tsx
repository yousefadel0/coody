// نظّم الجمعية: setup → the draw (a show) → schedule → monthly tracker → share. Saved on the phone only.
import "./jamaeya.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { hostLines } from "../../strings/host-lines.ar";
import { duo } from "../../duo/store";
import { StoryShare, PrivacyNote } from "../../components/ui";
import { copyText, downloadFile } from "../../lib/share";
import { toast } from "../../lib/toast";
import { confetti, vibrate } from "../../lib/fx";
import { track } from "../../lib/analytics";
import { rememberRun } from "../../lib/memory";
import { gate } from "../../plus/state";
import { PLUS } from "../../plus/config";
import { DEMO_NAMES, isDemo, tap, wait } from "../../lib/demo";
import { prefersReducedMotion } from "../../lib/env";
import {
  blank,
  currentIndex,
  decode,
  draw,
  due,
  encode,
  late,
  loadAll,
  monthLabel,
  months,
  monthStatus,
  newId,
  pot,
  saveAll,
  syncOrder,
  thisMonth,
  timing,
  validate,
  MAX_MEMBERS,
  type Jamaeya,
} from "./model";

const J = ar.jamaeya;
const money = (n: number) => `${n.toLocaleString("en-US")} ${J.cur}`;
type Step = "list" | "setup" | "order" | "board";

export default function JamaeyaTool({ tool }: ToolProps) {
  const demo = isDemo();
  const [all, setAll] = useState<Jamaeya[]>(() => (demo ? [] : loadAll()));
  const [cur, setCur] = useState<Jamaeya>(() => blank());
  const [step, setStep] = useState<Step>("setup");
  const [showDraw, setShowDraw] = useState(false);
  const fileIn = useRef<HTMLInputElement>(null);

  // open a jamaeya sent as a link (#j=...), or start with the list / a fresh one
  useEffect(() => {
    const m = location.hash.match(/#j=([\w-]+)/);
    if (m) {
      const j = decode(m[1]);
      history.replaceState(null, "", location.pathname + location.search);
      if (j) {
        open(j, true);
        toast(J.imported);
        return;
      }
      toast(J.importBad);
    }
    if (demo) return setCur(demoJamaeya());
    if (all.length) setStep("list");
  }, []);

  /** every change is saved right away (on this phone) */
  const update = (j: Jamaeya) => {
    setCur(j);
    if (demo || !j.name.trim()) return;
    setAll((list) => {
      const next = list.some((x) => x.id === j.id) ? list.map((x) => (x.id === j.id ? j : x)) : [j, ...list];
      saveAll(next);
      return next;
    });
  };
  function open(j: Jamaeya, save = false) {
    if (save) update(j);
    else setCur(j);
    setStep(j.locked ? "board" : j.members.length ? "order" : "setup");
  }

  return (
    <div class="jm-tool">
      {demo && <DemoBar onPlay={() => playDemo(setStep)} />}
      <p class="lead">{tool.promiseAr}</p>
      <PrivacyNote />

      {step === "list" && (
        <section class="card jm-list">
          <h2 class="card-title">📒 {J.mine}</h2>
          {all.map((j) => (
            <div class="jm-row" key={j.id}>
              <button class="jm-open" onClick={() => open(j)}>
                <b>{j.name}</b>
                <small>{t(J.summary, { members: j.members.length, months: months(j), pot: money(pot(j, 0)) })}</small>
              </button>
              <button
                class="jm-del"
                aria-label={J.del}
                onClick={() => {
                  if (!confirm(t(J.confirmDel, { name: j.name }))) return;
                  const next = all.filter((x) => x.id !== j.id);
                  setAll(next);
                  saveAll(next);
                }}
              >
                ×
              </button>
            </div>
          ))}
          <button
            class="btn btn--giant"
            onClick={() => {
              if (!gate(tool.id, { n: all.length + 1, limit: PLUS.sizes.jamaeyas, what: "جمعية" })) return;
              setCur(blank());
              setStep("setup");
            }}
          >
            + {J.newOne}
          </button>
          <button class="link-btn" onClick={() => fileIn.current?.click()}>
            📂 {J.importFile}
          </button>
        </section>
      )}

      {step === "setup" && (
        <Setup
          j={cur}
          onChange={update}
          onNext={() => {
            const j = { ...cur, order: syncOrder(cur) };
            update(j);
            setStep("order");
            duo.say("tea", "يلا القرعة! 🎲", "celebrate");
          }}
        />
      )}

      {step === "order" && (
        <Order
          j={cur}
          onChange={update}
          onDraw={() => setShowDraw(true)}
          onBack={() => setStep("setup")}
          onLock={() => {
            update({ ...cur, locked: true });
            setStep("board");
            rememberRun(tool.id, cur.members.length);
            track("tool_success", { tool: tool.id, members: cur.members.length, months: months(cur) }); // counts only
            confetti(80);
            duo.success("jamaeya");
            window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
          }}
        />
      )}

      {step === "board" && <Board j={cur} onChange={update} onBack={() => setStep(all.length ? "list" : "setup")} />}

      {showDraw && (
        <DrawShow
          j={cur}
          onDone={(order) => {
            update({ ...cur, order });
            setShowDraw(false);
            track("tool_run", { tool: tool.id, members: cur.members.length });
          }}
        />
      )}

      <input
        ref={fileIn}
        type="file"
        accept=".json,application/json"
        class="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!f) return;
          const text = await f.text();
          const j = decode(text.trim()) ?? (() => {
            try {
              const o = JSON.parse(text);
              return decode(btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
            } catch {
              return null;
            }
          })();
          if (!j) return toast(J.importBad);
          open(j, true);
          toast(J.imported);
        }}
      />
    </div>
  );
}

/* ============================== setup ============================== */
function Setup({ j, onChange, onNext }: { j: Jamaeya; onChange: (j: Jamaeya) => void; onNext: () => void }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [amountTxt, setAmountTxt] = useState(j.amount ? String(j.amount) : "");
  const input = useRef<HTMLInputElement>(null);
  const add = () => {
    const n = name.trim().slice(0, 30);
    if (!n || j.members.length >= MAX_MEMBERS) return;
    let nm = n,
      k = 2;
    while (j.members.some((m) => m.name === nm)) nm = `${n} ${k++}`;
    vibrate(8);
    onChange({ ...j, members: [...j.members, { id: newId(), name: nm, shares: 1 }] });
    setName("");
    input.current?.focus();
  };
  return (
    <section class="card jm-setup">
      <label class="jm-field">
        <span>{J.name}</span>
        <input type="text" value={j.name} placeholder={J.namePh} maxLength={40} onInput={(e) => onChange({ ...j, name: e.currentTarget.value })} />
      </label>
      <div class="jm-two">
        <label class="jm-field">
          <span>
            {J.amount} ({J.cur})
          </span>
          <input
            type="text"
            inputMode="decimal"
            dir="ltr"
            placeholder="1000"
            value={amountTxt}
            onInput={(e) => {
              setAmountTxt(e.currentTarget.value);
              const v = parseFloat(e.currentTarget.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[٫,]/g, "."));
              onChange({ ...j, amount: Number.isFinite(v) ? v : 0 });
            }}
          />
        </label>
        <label class="jm-field">
          <span>{J.start}</span>
          <input type="month" dir="ltr" value={j.start} onInput={(e) => e.currentTarget.value && onChange({ ...j, start: e.currentTarget.value })} />
        </label>
      </div>

      <div class="jm-field">
        <span>
          {J.members} ({j.members.length})
        </span>
        <form
          class="add-row-form"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input ref={input} type="text" enterKeyHint="done" placeholder={J.addPh} value={name} onInput={(e) => setName(e.currentTarget.value)} maxLength={30} />
          <button class="btn add-btn" type="submit">
            + {J.add}
          </button>
        </form>
        <p class="card-sub">{J.sharesHint}</p>
        <div class="chips jm-members">
          {j.members.map((m) => (
            <span class={`chip jm-member ${m.shares === 2 ? "is-two" : ""}`} key={m.id}>
              <button type="button" class="jm-share" onClick={() => onChange({ ...j, members: j.members.map((x) => (x.id === m.id ? { ...x, shares: x.shares === 2 ? 1 : 2 } : x)) })}>
                <bdi>{m.name}</bdi>
                {m.shares === 2 && <em>×2</em>}
              </button>
              <button type="button" class="jm-x" aria-label={`${J.del} ${m.name}`} onClick={() => onChange({ ...j, members: j.members.filter((x) => x.id !== m.id), order: j.order.filter((id) => id !== m.id) })}>
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {j.members.length > 0 && j.amount > 0 && <p class="jm-summary">{t(J.summary, { members: j.members.length, months: months(j), pot: money(pot(j, 0)) })}</p>}
      {err && <p class="warn">⚠️ {J.errs[err as keyof typeof J.errs]}</p>}
      <button
        class="btn btn--giant btn--shine jm-next"
        onClick={() => {
          const e = validate(j);
          setErr(e);
          if (e) return duo.say("tea", J.errs[e as keyof typeof J.errs], "annoyed");
          onNext();
        }}
      >
        {J.toDraw}
      </button>
    </section>
  );
}

/* ============================== order ============================== */
function Order({ j, onChange, onDraw, onLock, onBack }: { j: Jamaeya; onChange: (j: Jamaeya) => void; onDraw: () => void; onLock: () => void; onBack: () => void }) {
  const drag = useRef<number | null>(null);
  const move = (a: number, b: number) => {
    if (b < 0 || b >= j.order.length) return;
    const o = j.order.slice();
    [o[a], o[b]] = [o[b], o[a]];
    onChange({ ...j, order: o });
  };
  const name = (id: string) => j.members.find((m) => m.id === id)?.name ?? "";
  return (
    <section class="jm-order">
      <h2 class="section-title display">
        <span>{J.orderTitle}</span>
      </h2>
      <p class="card-sub center">{J.orderHint}</p>
      <button class="btn btn--sun btn--giant jm-draw-btn" onClick={onDraw}>
        <span class="jm-dice" aria-hidden="true">
          🎲
        </span>
        {J.drawBtn}
      </button>
      <ol class="jm-slots">
        {j.order.map((id, i) => (
          <li
            key={`${id}-${i}`}
            class="jm-slot"
            draggable
            style={{ "--i": i }}
            onDragStart={() => (drag.current = i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (drag.current !== null) move(drag.current, i);
              drag.current = null;
            }}
          >
            <span class="jm-n display">{i + 1}</span>
            <span class="jm-who">
              <b>
                <bdi>{name(id)}</bdi>
              </b>
              <small>{monthLabel(j.start, i)}</small>
            </span>
            <span class="jm-arrows">
              <button aria-label="فوق" disabled={i === 0} onClick={() => move(i, i - 1)}>
                ▲
              </button>
              <button aria-label="تحت" disabled={i === j.order.length - 1} onClick={() => move(i, i + 1)}>
                ▼
              </button>
            </span>
          </li>
        ))}
      </ol>
      <button class="btn btn--ok btn--giant jm-lock" onClick={onLock}>
        {J.lock}
      </button>
      <button class="btn btn--ghost" onClick={onBack}>
        ← {J.edit}
      </button>
    </section>
  );
}

/* ============================== the draw: a show ============================== */
function DrawShow({ j, onDone }: { j: Jamaeya; onDone: (order: string[]) => void }) {
  const final = useMemo(() => draw(j.order.length ? j.order : syncOrder(j)), []);
  const [shown, setShown] = useState(0);
  const [reel, setReel] = useState("");
  const [fast, setFast] = useState(false);
  const fastRef = useRef(false);
  fastRef.current = fast;
  const names = j.members.map((m) => m.name);
  const nameOf = (id: string) => j.members.find((m) => m.id === id)?.name ?? "";

  useEffect(() => {
    let alive = true;
    const reduce = prefersReducedMotion();
    duo.dialogue(hostLines.jamaeya.drawStart);
    (async () => {
      await wait(reduce ? 200 : 1600);
      for (let i = 0; i < final.length && alive; i++) {
        // slot machine: names flicker, slowing down, then land
        const spins = reduce || fastRef.current ? 2 : final.length > 10 ? 7 : 12;
        for (let k = 0; k < spins && alive; k++) {
          setReel(names[(k + i * 3) % names.length]);
          await wait(fastRef.current ? 30 : 55 + k * 9);
        }
        if (!alive) return;
        setReel(nameOf(final[i]));
        setShown(i + 1);
        vibrate(12);
        if (!fastRef.current) confetti(18);
        if (i < 2 || i === final.length - 1) duo.dialogue(hostLines.jamaeya.land, { name: nameOf(final[i]) });
        await wait(fastRef.current ? 120 : final.length > 10 ? 420 : 750);
      }
      if (!alive) return;
      duo.dialogue(hostLines.jamaeya.drawDone);
      confetti(70);
      await wait(1100);
      onDone(final);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div class="jm-show" role="dialog" aria-modal="true" aria-label={J.drawing}>
      <div class="jm-show-rays" aria-hidden="true" />
      <div class="jm-show-box">
        <div class={`jm-big-dice ${shown < final.length ? "is-rolling" : ""}`} aria-hidden="true">
          🎲
        </div>
        <div class="jm-reel" aria-live="polite">
          <span key={reel}>{reel || "…"}</span>
        </div>
        <ol class="jm-landed">
          {final.slice(0, shown).map((id, i) => (
            <li key={i} style={{ "--i": i }}>
              <span class="jm-n display">{i + 1}</span>
              <bdi>{nameOf(id)}</bdi>
              <small>{monthLabel(j.start, i)}</small>
            </li>
          ))}
        </ol>
        {shown < final.length && (
          <button class="btn btn--paper jm-fast" onClick={() => setFast(true)}>
            {J.faster}
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================== board: schedule + tracker + share ============================== */
function Board({ j, onChange, onBack }: { j: Jamaeya; onChange: (j: Jamaeya) => void; onBack: () => void }) {
  const total = months(j);
  const now = Math.max(0, Math.min(total - 1, currentIndex(j.start)));
  const [m, setM] = useState(now);
  const [me, setMe] = useState<string>("");
  const [editAmount, setEditAmount] = useState(false);
  const [newAmount, setNewAmount] = useState("");
  const st = monthStatus(j, m);
  const lateList = late(j);
  const name = (id: string) => j.members.find((x) => x.id === id)?.name ?? "";

  useEffect(() => {
    if (lateList.length) setTimeout(() => duo.dialogue(hostLines.jamaeya.late, { name: lateList[0].member.name }), 1800);
  }, []);

  const togglePaid = (id: string) => {
    const set = new Set(j.paid[m] ?? []);
    const was = set.has(id);
    was ? set.delete(id) : set.add(id);
    const next = { ...j, paid: { ...j.paid, [m]: [...set] } };
    onChange(next);
    vibrate(was ? 6 : [10, 30, 10]);
    if (!was) {
      const s = monthStatus(next, m);
      if (s.complete) {
        confetti(90);
        duo.dialogue(hostLines.jamaeya.full);
      } else duo.dialogue(hostLines.jamaeya.paid, { name: name(id) });
    }
  };

  const summary = () => {
    const lines = [t(J.text, { name: j.name, month: monthLabel(j.start, m), who: st.receiver?.name ?? "" })];
    if (st.paid.length) lines.push(t(J.textPaid, { list: st.paid.map((x) => x.name).join("، ") }));
    if (st.unpaid.length) lines.push(t(J.textLeft, { list: st.unpaid.map((x) => x.name).join("، ") }));
    lines.push("", t(J.textFoot, { url: `${location.host}/t/jamaeya` }));
    return lines.join("\n");
  };
  const myMonth = me ? j.order.indexOf(me) : -1;

  return (
    <div class="jm-board">
      <div class="jm-head card">
        <h2 class="card-title">💸 {j.name}</h2>
        <p class="card-sub">{t(J.summary, { members: j.members.length, months: total, pot: money(pot(j, m)) })}</p>
      </div>

      {/* tracker */}
      <section class="card jm-tracker">
        <div class="jm-month-nav">
          <button class="icon-btn" aria-label={J.prev} disabled={m === 0} onClick={() => setM(m - 1)}>
            ›
          </button>
          <h3 class="display">{t(J.trackerTitle, { month: monthLabel(j.start, m) })}</h3>
          <button class="icon-btn" aria-label={J.next} disabled={m >= total - 1} onClick={() => setM(m + 1)}>
            ‹
          </button>
        </div>
        <p class="jm-receiver">
          🎉 {J.receives}: <b>{st.receiver?.name}</b> · {money(st.pot)}
        </p>
        <div class="progress" role="progressbar" aria-valuenow={Math.round((st.collected / st.pot) * 100)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${Math.min(100, (st.collected / st.pot) * 100)}%` }} />
        </div>
        <p class="card-sub">{st.complete ? J.full : t(J.collected, { x: money(st.collected), y: money(st.pot) })}</p>
        <ul class="jm-pay">
          {j.members.map((mem) => {
            const isPaid = st.paid.some((x) => x.id === mem.id);
            const isLate = !isPaid && m <= currentIndex(j.start);
            return (
              <li key={mem.id} class={`${isPaid ? "is-paid" : ""} ${isLate ? "is-late" : ""}`}>
                <span class="jm-pay-name">
                  <bdi>{mem.name}</bdi>
                  {mem.shares === 2 && <em>×2</em>}
                  {isLate && <span class="jm-late">👀 {J.lateTag}</span>}
                </span>
                <span class="jm-pay-due">{money(due(j, mem, m))}</span>
                <button class={`jm-stamp ${isPaid ? "on" : ""}`} onClick={() => togglePaid(mem.id)} aria-pressed={isPaid}>
                  {isPaid ? J.paid : J.markPaid}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* schedule */}
      <section class="jm-schedule">
        <h2 class="section-title display">
          <span>{J.scheduleTitle}</span>
        </h2>
        <p class="jm-debate">😉 {J.debate}</p>
        <ol class="jm-timeline">
          {j.order.map((id, i) => {
            const s = monthStatus(j, i);
            return (
              <li key={i} class={`${i === now ? "is-now" : ""} ${s.complete ? "is-done" : ""}`} style={{ "--i": i }} onClick={() => setM(i)}>
                <span class="jm-dot" aria-hidden="true" />
                <span class="jm-t-month">{monthLabel(j.start, i)}</span>
                <b class="jm-t-who">
                  <bdi>{name(id)}</bdi>
                </b>
                <span class="jm-t-pot">{money(pot(j, i))}</span>
                <span class={`jm-t-tag ${timing(j, i)}`}>{timing(j, i) === "early" ? J.early : J.late}</span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* share + move */}
      <section class="card jm-share-card">
        <h3 class="card-title">📤 {J.shareTitle}</h3>
        <button
          class="btn btn--ok"
          onClick={async () => {
            track("share_click", { tool: "jamaeya", what: "text" });
            const text = summary();
            try {
              if (navigator.share) return void (await navigator.share({ text }));
            } catch (e) {
              if ((e as DOMException)?.name === "AbortError") return;
            }
            if (await copyText(text)) toast(J.copied);
          }}
        >
          💬 {J.shareText}
        </button>
        <div class="jm-move">
          <button
            class="btn btn--paper"
            onClick={async () => {
              if (await copyText(`${location.origin}/t/jamaeya#j=${encode(j)}`)) toast(J.linkCopied);
            }}
          >
            🔗 {J.exportLink}
          </button>
          <button class="btn btn--paper" onClick={() => downloadFile(new File([JSON.stringify({ v: 1, j }, null, 1)], `Coody_Jamaeya_${j.name || "1"}.json`, { type: "application/json" }))}>
            ⬇️ {J.exportFile}
          </button>
        </div>
        <p class="card-sub">🔒 {J.moveHint}</p>
      </section>

      <div class="card">
        <label class="jm-field">
          <span>{J.whoAmI}</span>
          <select value={me} onChange={(e) => setMe(e.currentTarget.value)}>
            <option value="">—</option>
            {j.members.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <StoryShare
        toolId="jamaeya"
        fileName={`Coody_Jamaeya.png`}
        switchLabel={J.showAmounts}
        switchSub={J.showAmountsSub}
        deps={[me]}
        build={(amounts) => ({
          kicker: J.storyKicker,
          title: myMonth >= 0 ? t(J.storyMe, { month: monthLabel(j.start, myMonth) }) : J.storyAll,
          lines: [
            { icon: "👥", label: J.members, value: String(j.members.length) },
            { icon: "🗓️", label: "عدد الشهور", value: String(total) },
            ...(amounts ? [{ icon: "💰", label: "القبضة", value: money(pot(j, 0)) }] : []),
            ...(myMonth >= 0 ? [{ icon: "🎲", label: "دوري", value: `#${myMonth + 1}` }] : []),
          ],
          footnote: "ومحدش يقول اتظلمت 😉",
          mascot: "celebrate",
          host: "amazed",
        })}
      />

      {/* change the amount mid-way */}
      <div class="card">
        {editAmount ? (
          <div class="jm-amount-edit">
            <p class="warn">⚠️ {J.changeWarn}</p>
            <input type="text" inputMode="decimal" dir="ltr" value={newAmount} placeholder={String(j.amount)} onInput={(e) => setNewAmount(e.currentTarget.value)} />
            <button
              class="btn"
              onClick={() => {
                const v = parseFloat(newAmount);
                if (!(v > 0)) return;
                onChange({ ...j, amountChanges: [...(j.amountChanges ?? []), { fromMonth: Math.min(total - 1, currentIndex(j.start) + 1), amount: v }] });
                setEditAmount(false);
              }}
            >
              {J.save}
            </button>
          </div>
        ) : (
          <button class="link-btn" onClick={() => setEditAmount(true)}>
            ✏️ {J.changeAmount}
          </button>
        )}
      </div>

      <button class="btn btn--ghost" onClick={onBack}>
        ← {J.mine}
      </button>
    </div>
  );
}

/* ============================== demo mode (screen recordings) ============================== */
function demoJamaeya(): Jamaeya {
  const j = blank(thisMonth());
  j.name = "جمعية الشلة";
  j.amount = 1000;
  j.members = DEMO_NAMES.slice(0, 6).map((name, i) => ({ id: newId(), name, shares: i === 1 ? 2 : 1 }));
  j.order = syncOrder(j);
  return j;
}

function DemoBar({ onPlay }: { onPlay: () => void }) {
  return (
    <div class="demo-bar">
      <button class="btn btn--sun" onClick={onPlay}>
        {J.demoPlay}
      </button>
    </div>
  );
}

async function playDemo(setStep: (s: Step) => void) {
  document.querySelector(".demo-bar")?.remove();
  setStep("setup");
  await wait(1200);
  await tap(document.querySelector(".jm-next"), 900);
  await tap(document.querySelector(".jm-draw-btn"), 200);
  // wait for the draw show to finish
  for (let i = 0; i < 60 && document.querySelector(".jm-show"); i++) await wait(250);
  await wait(900);
  await tap(document.querySelector(".jm-lock"), 2200);
  const stamps = Array.from(document.querySelectorAll(".jm-stamp"));
  for (const s of stamps) await tap(s, 650);
  await wait(1500);
  document.querySelector(".jm-schedule")?.scrollIntoView({ behavior: "smooth", block: "start" });
  await wait(2500);
  document.querySelector(".story-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
}
