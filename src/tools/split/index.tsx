// قسّم حساب الخروجة: no files, so it has to be lightning fast to fill on a phone.
import "./split.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { Segment, StoryShare, Switch } from "../../components/ui";
import { Mascot } from "../../components/Mascot";
import { track } from "../../lib/analytics";
import { rememberRun } from "../../lib/memory";
import { copyText } from "../../lib/share";
import { toast } from "../../lib/toast";
import { today } from "../../lib/format";
import { vibrate } from "../../lib/fx";
import { CURRENCIES, NO_EXTRAS, computeSplit, money, parseAmount, type Extras, type Item, type Person, type Rounding } from "./calc";

const S = ar.split;
const GROUP_KEY = "coody.split.group";
let seq = 0;
const uid = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Numeric field that keeps what you typed (Arabic digits, commas) and reports the number. */
function Num({ value, onChange, label, placeholder, suggestions, cls = "" }: { value: number; onChange: (n: number) => void; label: string; placeholder?: string; suggestions?: number[]; cls?: string }) {
  const [txt, setTxt] = useState(value ? String(value) : "");
  useEffect(() => {
    if (parseAmount(txt) !== value) setTxt(value ? String(value) : "");
  }, [value]);
  return (
    <label class={`num ${cls}`}>
      <span class="num-label">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        dir="ltr"
        placeholder={placeholder ?? "0"}
        value={txt}
        onInput={(e) => {
          setTxt(e.currentTarget.value);
          onChange(parseAmount(e.currentTarget.value));
        }}
      />
      {suggestions && (
        <span class="num-sugg">
          {suggestions.map((n) => (
            <button
              type="button"
              key={n}
              class={value === n ? "on" : ""}
              onClick={() => {
                setTxt(String(n));
                onChange(n);
              }}
            >
              {n}%
            </button>
          ))}
        </span>
      )}
    </label>
  );
}

export default function SplitTool({ tool }: ToolProps) {
  const [people, setPeople] = useState<Person[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [ex, setEx] = useState<Extras>(NO_EXTRAS);
  const [rounding, setRounding] = useState<Rounding>(0);
  const [payer, setPayer] = useState<string>("");
  const [cur, setCur] = useState<string>("EGP");
  const [name, setName] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [saved] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(GROUP_KEY) || "[]");
    } catch {
      return [];
    }
  });
  const nameInput = useRef<HTMLInputElement>(null);
  const tracked = useRef(false);
  const sym = CURRENCIES.find((c) => c.code === cur)?.sym ?? "ج.م";

  // remember the group (on this phone only) for "نفس الشلة؟"
  useEffect(() => {
    if (people.length >= 2) localStorage.setItem(GROUP_KEY, JSON.stringify(people.map((p) => p.name)));
  }, [people]);

  const addPerson = (n: string) => {
    const clean = n.trim().slice(0, 40);
    if (!clean) return;
    vibrate(8);
    // same name twice ("كريم" and "كريم")? number the second one so "who pays whom" stays clear
    setPeople((l) => {
      let nm = clean,
        k = 2;
      while (l.some((p) => p.name === nm)) nm = `${clean} ${k++}`;
      return [...l, { id: uid(), name: nm }];
    });
    setName("");
    nameInput.current?.focus();
  };
  const removePerson = (id: string) => {
    setPeople((l) => l.filter((p) => p.id !== id));
    setItems((l) => l.map((it) => ({ ...it, shares: it.shares.filter((s) => s !== id) })));
    if (payer === id) setPayer("");
  };
  const addItem = () => {
    vibrate(8);
    const id = uid();
    setItems((l) => [...l, { id, name: "", price: 0, qty: 1, shares: [] }]);
    setTimeout(() => document.querySelector<HTMLInputElement>(`[data-item="${id}"] .price input`)?.focus(), 50);
  };
  const patchItem = (id: string, p: Partial<Item>) => setItems((l) => l.map((it) => (it.id === id ? { ...it, ...p } : it)));
  const toggleShare = (it: Item, pid: string) => patchItem(it.id, { shares: it.shares.includes(pid) ? it.shares.filter((s) => s !== pid) : [...it.shares, pid] });

  const ready = people.length >= 2 && items.some((it) => it.price > 0);
  const res = useMemo(() => (ready ? computeSplit(people, items, ex, rounding, payer || undefined) : null), [people, items, ex, rounding, payer, ready]);

  useEffect(() => {
    if (res && res.bill > 0 && !tracked.current) {
      tracked.current = true;
      rememberRun(tool.id, items.length);
      track("tool_success", { tool: tool.id, people: people.length, items: items.length }); // counts only
    }
  }, [res]);

  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "";

  const summary = () => {
    if (!res) return "";
    const lines = [S.textHeader, ...res.people.filter((p) => p.total > 0).map((p) => `• ${p.name}: ${money(p.total, sym)}`), `${S.total}: ${money(res.bill, sym)}`];
    if (res.transfers.length) lines.push("", `${S.transfers}:`, ...res.transfers.map((tr) => `${t(S.pays, { from: nameOf(tr.from), to: nameOf(tr.to) })}: ${money(tr.amount, sym)}`));
    lines.push("", t(S.textFooter, { url: `${location.host}/t/split` }));
    return lines.join("\n");
  };

  return (
    <div class="split-tool">
      <p class="lead">{tool.promiseAr}</p>

      {/* 1. people */}
      <section class="card split-sec">
        <h2 class="card-title">
          <span class="step-n">1</span> {S.people}
        </h2>
        {people.length === 0 && saved.length >= 2 && (
          <button class="btn btn--sun same-group" onClick={() => setPeople(saved.map((n) => ({ id: uid(), name: n })))}>
            👯 {S.sameGroup} <small>{saved.slice(0, 4).join("، ")}</small>
          </button>
        )}
        <form
          class="add-row-form"
          onSubmit={(e) => {
            e.preventDefault();
            addPerson(name);
          }}
        >
          <input ref={nameInput} type="text" enterKeyHint="done" placeholder={S.addPerson} value={name} onInput={(e) => setName(e.currentTarget.value)} maxLength={40} />
          <button class="btn add-btn" type="submit">
            + {S.add}
          </button>
        </form>
        <div class="chips people-chips">
          {people.map((p) => (
            <span class="chip person-chip" key={p.id}>
              <bdi>{p.name}</bdi>
              <button type="button" aria-label={`امسح ${p.name}`} onClick={() => removePerson(p.id)}>
                ×
              </button>
            </span>
          ))}
        </div>
        {people.length < 2 && <p class="card-sub">{S.needPeople}</p>}
      </section>

      {/* 2. items */}
      <section class="card split-sec">
        <h2 class="card-title">
          <span class="step-n">2</span> {S.items}
        </h2>
        <div class="items">
          {items.map((it, i) => (
            <div class={`item ${it.price > 0 && !it.shares.length ? "is-orphan" : ""}`} key={it.id} data-item={it.id} style={{ "--i": i }}>
              <div class="item-top">
                <input class="item-name" type="text" placeholder={S.itemName} value={it.name} onInput={(e) => patchItem(it.id, { name: e.currentTarget.value })} maxLength={40} />
                <button type="button" class="item-del" aria-label="امسح" onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}>
                  ×
                </button>
              </div>
              <div class="item-nums">
                <Num cls="price" label={`${S.price} (${sym})`} value={it.price} onChange={(price) => patchItem(it.id, { price })} />
                <div class="qty">
                  <span class="num-label">{S.qty}</span>
                  <div class="qty-ctl">
                    <button type="button" onClick={() => patchItem(it.id, { qty: Math.max(1, it.qty - 1) })} aria-label="أقل">
                      −
                    </button>
                    <b>{it.qty}</b>
                    <button type="button" onClick={() => patchItem(it.id, { qty: it.qty + 1 })} aria-label="أكتر">
                      +
                    </button>
                  </div>
                </div>
              </div>
              <div class="share-row" role="group" aria-label={S.whoShared}>
                <button
                  type="button"
                  class={`share-chip all ${people.length && it.shares.length === people.length ? "on" : ""}`}
                  onClick={() => patchItem(it.id, { shares: it.shares.length === people.length ? [] : people.map((p) => p.id) })}
                >
                  {S.everyone}
                </button>
                {people.map((p) => (
                  <button type="button" key={p.id} class={`share-chip ${it.shares.includes(p.id) ? "on" : ""}`} onClick={() => toggleShare(it, p.id)}>
                    <bdi>{p.name}</bdi>
                  </button>
                ))}
              </div>
              {it.price > 0 && !it.shares.length && <p class="orphan-note">⚠️ {S.unassigned}</p>}
            </div>
          ))}
        </div>
        <button class="btn btn--giant add-item" onClick={addItem}>
          + {S.addItem}
        </button>
      </section>

      {/* 3. extras */}
      <details class="card split-sec">
        <summary class="card-title">
          <span class="step-n">3</span> {S.extras}
        </summary>
        <p class="card-sub">🧾 {S.extrasHint}</p>
        <div class="extras-grid">
          <Num label={S.service} value={ex.servicePct} onChange={(servicePct) => setEx({ ...ex, servicePct })} suggestions={[10, 12, 14]} />
          <Num label={S.tax} value={ex.taxPct} onChange={(taxPct) => setEx({ ...ex, taxPct })} suggestions={[14]} />
          <Num label={`${S.delivery} (${sym})`} value={ex.delivery} onChange={(delivery) => setEx({ ...ex, delivery })} />
          <Num label={`${S.tip} (${sym})`} value={ex.tip} onChange={(tip) => setEx({ ...ex, tip })} />
          <div class="discount">
            <Num label={S.discount} value={ex.discount} onChange={(discount) => setEx({ ...ex, discount })} />
            <div class="seg">
              {(["amount", "pct"] as const).map((m) => (
                <button key={m} type="button" role="radio" aria-checked={ex.discountMode === m} onClick={() => setEx({ ...ex, discountMode: m })}>
                  {m === "pct" ? "%" : sym}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Switch label={S.taxOnService} checked={ex.taxOnService} onChange={(taxOnService) => setEx({ ...ex, taxOnService })} />
        <Switch label={S.byShare} checked={ex.byShare} onChange={(byShare) => setEx({ ...ex, byShare })} />
      </details>

      {/* 4. result */}
      {!ready ? (
        <p class="warn">💡 {people.length < 2 ? S.needPeople : S.needItems}</p>
      ) : (
        res && (
          <section class="split-result">
            <h2 class="section-title display">
              <span>{S.result}</span>
            </h2>
            <div class="card">
              <Segment<string>
                label={S.rounding}
                value={String(rounding)}
                options={[
                  { v: "0", label: S.roundNone },
                  { v: "0.5", label: S.roundHalf },
                  { v: "1", label: S.roundOne },
                ]}
                onChange={(v) => setRounding(+v as Rounding)}
              />
              <Segment<string> label={S.currency} value={cur} options={CURRENCIES.map((c) => ({ v: c.code, label: c.sym }))} onChange={setCur} />
              <div class="opt">
                <span class="opt-label">{S.payer}</span>
                <div class="chips">
                  {people.map((p) => (
                    <button type="button" key={p.id} class={`share-chip ${payer === p.id ? "on" : ""}`} onClick={() => setPayer(payer === p.id ? "" : p.id)}>
                      💳 <bdi>{p.name}</bdi>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div class="totals">
              {res.people.map((p, i) => (
                <button type="button" class={`total-card ${open === p.id ? "is-open" : ""}`} key={p.id} style={{ "--i": i }} onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
                  <span class="tc-name">
                    <bdi>{p.name}</bdi>
                    {payer === p.id && " 💳"}
                  </span>
                  <span class="tc-total display">{money(p.total, sym)}</span>
                  {open === p.id && (
                    <span class="tc-break">
                      <span>
                        {S.subtotal}: {money(p.food, sym)}
                      </span>
                      {p.discount > 0 && <span>− {money(p.discount, sym)}</span>}
                      {p.service > 0 && <span>+ {S.service.replace(" %", "")}: {money(p.service, sym)}</span>}
                      {p.tax > 0 && <span>+ {S.tax.replace(" %", "")}: {money(p.tax, sym)}</span>}
                      {p.delivery > 0 && <span>+ {S.delivery}: {money(p.delivery, sym)}</span>}
                      {p.tip > 0 && <span>+ {S.tip}: {money(p.tip, sym)}</span>}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <p class="bill-line">
              {S.total}: <b class="display">{money(res.bill, sym)}</b>
            </p>
            {res.unassigned > 0 && <p class="warn">⚠️ {S.unassigned} ({money(res.unassigned, sym)})</p>}
            {res.roundDiff !== 0 && res.absorber && <p class="card-sub center">{t(S.roundDiff, { n: money(res.roundDiff, sym), name: nameOf(res.absorber) })}</p>}
            {res.equalGain && <p class="equal-gain">{t(S.equalGain, { n: money(res.equalGain.amount, sym) })}</p>}

            {payer && (
              <div class="card transfers">
                <h3 class="card-title">💸 {S.transfers}</h3>
                {res.transfers.length ? (
                  <ul>
                    {res.transfers.map((tr) => (
                      <li key={tr.from}>
                        <span>{t(S.pays, { from: nameOf(tr.from), to: nameOf(tr.to) })}</span>
                        <b>{money(tr.amount, sym)}</b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>{S.noTransfers}</p>
                )}
              </div>
            )}

            <div class="split-share">
              <button
                class="btn btn--ok"
                onClick={async () => {
                  track("share_click", { tool: tool.id, what: "text" });
                  const text = summary();
                  try {
                    if (navigator.share) return void (await navigator.share({ text }));
                  } catch (e) {
                    if ((e as DOMException)?.name === "AbortError") return;
                  }
                  if (await copyText(text)) toast(S.copied);
                }}
              >
                💬 {S.shareText}
              </button>
              <button
                class="btn btn--paper"
                onClick={async () => {
                  if (await copyText(summary())) toast(S.copied);
                }}
              >
                📋 {S.copyText}
              </button>
            </div>

            <StoryShare
              toolId={tool.id}
              fileName={`Coody_Split_${today()}.png`}
              build={(names) => {
                const sorted = [...res.people].sort((a, b) => b.total - a.total);
                return {
                  kicker: S.storyKicker,
                  title: res.equalGain ? t(S.equalGain, { n: money(res.equalGain.amount, sym) }) : t(S.storyTitle, { people: people.length }),
                  lines: names
                    ? sorted.slice(0, 6).map((p) => ({ icon: "🍽️", label: p.name, value: money(p.total, sym) }))
                    : [
                        { icon: "🧾", label: S.storyTotal, value: money(res.bill, sym) },
                        { icon: "👥", label: S.people.replace("؟", ""), value: String(people.length) },
                        { icon: "⬆️", label: "أعلى حساب", value: money(sorted[0].total, sym) },
                        { icon: "⬇️", label: "أقل حساب", value: money(sorted[sorted.length - 1].total, sym) },
                      ],
                  footnote: "⚖️ بالمليم، من غير خناق",
                  mascot: "celebrate",
            host: "amazed",
                };
              }}
            />
            <div class="split-done">
              <Mascot mood="success" size={120} />
              <p class="catchphrase">☕ {ar.brand.catchphrase}</p>
            </div>
          </section>
        )
      )}

      {(people.length > 0 || items.length > 0) && (
        <button
          class="btn btn--ghost"
          onClick={() => {
            setItems([]);
            setEx(NO_EXTRAS);
            setPayer("");
            tracked.current = false;
          }}
        >
          ↻ {S.reset}
        </button>
      )}
    </div>
  );
}
