// فاتورة في 20 ثانية: the notebook (who owes what) → the form → the ready invoice.
import "./invoice.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { duo } from "../../duo/store";
import { track } from "../../lib/analytics";
import { rememberRun } from "../../lib/memory";
import { canShareFile, copyText, downloadFile, shareFile } from "../../lib/share";
import { toast } from "../../lib/toast";
import { today } from "../../lib/format";
import { confetti, vibrate } from "../../lib/fx";
import { isDemo, tap, wait } from "../../lib/demo";
import { gateMonthly, gatePerk, monthLeft, recordMonthUse, usePlus } from "../../plus/state";
import { money, parseAmount } from "../split/calc";
import { renderInvoice } from "./draw";
import { dashboard, emptyBook, invoiceNo, lineTotal, mergeBooks, parseBook, quickItems, shortDate, totals, usableLines, waPhone, type Book, type Invoice, type Line, type Shop, type ThemeId } from "./model";

const S = ar.invoice;
const KEY = "coody.invoices.v1";
const BACKUP_KEY = "coody.invoices.backup"; // how many invoices the last backup had
const host = new URL(__SITE__).host;
let n = 0;
const uid = () => `${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const newLine = (name = "", price = 0): Line => ({ id: uid(), name, price, qty: 1 });
const cash = (v: number) => money(v, S.sym);

const loadBook = (): Book => {
  try {
    return parseBook(localStorage.getItem(KEY) || "") ?? emptyBook();
  } catch {
    return emptyBook();
  }
};

type View = { at: "book" } | { at: "form"; draft: Invoice; isNew: boolean } | { at: "ready"; id: string };

export default function InvoiceTool({ tool }: ToolProps) {
  const demo = isDemo();
  const [book, setBook] = useState<Book>(() => (demo ? demoBook() : loadBook()));
  const [view, setView] = useState<View>({ at: "book" });

  /** Saves first, so nobody walks away thinking a lost invoice was kept. */
  const commit = (next: Book) => {
    setBook(next);
    if (demo) return true;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      return true;
    } catch {
      toast(S.saveFail, 7000);
      return false;
    }
  };
  const go = (v: View) => {
    setView(v);
    window.scrollTo(0, 0);
  };
  const start = () => {
    if (!demo && !gateMonthly(tool.id)) return;
    vibrate(8);
    const theme = book.invoices[0]?.theme ?? "classic";
    go({ at: "form", isNew: true, draft: { id: uid(), no: book.seq + 1, at: Date.now(), customer: "", phone: "", lines: [newLine()], shipping: 0, discount: 0, paid: 0, note: book.invoices[0]?.note ?? "", theme } });
  };
  const patch = (inv: Invoice) => commit({ ...book, invoices: book.invoices.map((i) => (i.id === inv.id ? inv : i)) });

  const finish = (inv: Invoice, shop: Shop, isNew: boolean) => {
    const clean = { ...inv, customer: inv.customer.trim(), note: inv.note.trim(), lines: usableLines(inv.lines), paid: totals(inv).paid };
    commit({ shop, seq: Math.max(book.seq, clean.no), invoices: isNew ? [clean, ...book.invoices] : book.invoices.map((i) => (i.id === clean.id ? clean : i)) });
    if (isNew) {
      if (!demo) {
        recordMonthUse(tool.id);
        rememberRun(tool.id, 1);
        navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear the notebook
        track("tool_success", { tool: tool.id, items: clean.lines.length }); // counts only
      }
      confetti(50);
      duo.success(tool.id);
    }
    go({ at: "ready", id: clean.id });
  };

  const open = view.at === "ready" ? book.invoices.find((i) => i.id === view.id) : undefined;

  return (
    <div class="inv">
      {demo && view.at === "book" && (
        <button class="btn btn--sun inv-demo" onClick={playDemo}>
          {S.demoPlay}
        </button>
      )}
      {view.at === "form" ? (
        <Form key={view.draft.id} start={view.draft} isNew={view.isNew} book={book} onBack={() => go(view.isNew ? { at: "book" } : { at: "ready", id: view.draft.id })} onDone={(i, s) => finish(i, s, view.isNew)} />
      ) : open ? (
        <Ready
          inv={open}
          book={book}
          toolId={tool.id}
          onBack={() => go({ at: "book" })}
          onChange={patch}
          onShop={(shop) => commit({ ...book, shop })}
          onEdit={() => go({ at: "form", draft: open, isNew: false })}
          onAnother={start}
          onDelete={() => {
            if (!confirm(t(S.delAsk, { no: invoiceNo(open.no) }))) return;
            commit({ ...book, invoices: book.invoices.filter((i) => i.id !== open.id) });
            go({ at: "book" });
          }}
        />
      ) : (
        <BookView book={book} demo={demo} toolId={tool.id} promise={tool.promiseAr} onNew={start} onOpen={(id) => go({ at: "ready", id })} onBook={commit} />
      )}
    </div>
  );
}

/* ============================== the notebook ============================== */
function BookView({ book, demo, toolId, promise, onNew, onOpen, onBook }: { book: Book; demo: boolean; toolId: string; promise?: string; onNew: () => void; onOpen: (id: string) => void; onBook: (b: Book) => boolean }) {
  usePlus(); // re-render when Plus switches on
  const [owedOnly, setOwedOnly] = useState(false);
  const [shown, setShown] = useState(30);
  const d = dashboard(book.invoices);
  const list = book.invoices.filter((i) => !owedOnly || totals(i).due > 0);
  const left = monthLeft(toolId);
  return (
    <>
      {d.count === 0 ? (
        <p class="lead">{promise}</p>
      ) : (
        <div class="inv-dash">
          <div class="inv-dash-main">
            <span>{S.today}</span>
            <b class="display">{cash(d.today)}</b>
          </div>
          <button type="button" class="inv-dash-side" onClick={() => setOwedOnly(true)}>
            <span>{S.due}</span>
            <b class="display">{d.due ? cash(d.due) : S.none}</b>
            {d.owing > 0 && <small>{t(S.owing, { n: d.owing })}</small>}
          </button>
        </div>
      )}

      <button class="btn btn--giant btn--shine inv-new" onClick={onNew}>
        + {S.create}
      </button>
      {!demo && left <= 5 && <p class="inv-left">{t(S.left, { n: left })}</p>}

      {d.count === 0 ? (
        <p class="inv-empty">☕ {S.empty}</p>
      ) : (
        <>
          <div class="seg inv-filter" role="radiogroup" aria-label={S.back}>
            <button type="button" role="radio" aria-checked={!owedOnly} onClick={() => setOwedOnly(false)}>
              {S.all} ({d.count})
            </button>
            <button type="button" role="radio" aria-checked={owedOnly} onClick={() => setOwedOnly(true)}>
              {S.owed} ({d.owing})
            </button>
          </div>
          {list.length === 0 && <p class="inv-empty">{S.noOwed}</p>}
          <ul class="inv-list">
            {list.slice(0, shown).map((i) => {
              const x = totals(i);
              return (
                <li key={i.id}>
                  <button type="button" onClick={() => onOpen(i.id)}>
                    <span class="inv-who">
                      <b>
                        <bdi>{i.customer || S.guest}</bdi>
                      </b>
                      <small>
                        <bdi dir="ltr">{invoiceNo(i.no)}</bdi> · {shortDate(i.at)}
                      </small>
                    </span>
                    <span class="inv-sum">
                      <b class="display">{cash(x.total)}</b>
                      <em class={x.due ? "is-due" : ""}>{x.due ? t(S.dueChip, { n: cash(x.due) }) : S.paid}</em>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {list.length > shown && (
            <button class="btn btn--ghost" onClick={() => setShown(shown + 30)}>
              +{list.length - shown}
            </button>
          )}
        </>
      )}
      <Backup book={book} demo={demo} onBook={onBook} />
      <p class="inv-legal">{S.legal}</p>
    </>
  );
}

function Backup({ book, demo, onBook }: { book: Book; demo: boolean; onBook: (b: Book) => boolean }) {
  const file = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(() => {
    try {
      return Number(localStorage.getItem(BACKUP_KEY)) || 0;
    } catch {
      return 0;
    }
  });
  const pending = demo ? 0 : book.seq - saved;
  return (
    <details class="inv-backup" open={pending >= 10}>
      <summary>
        💾 {S.backup}
        {pending >= 10 && <small>{t(S.backupNudge, { n: pending })}</small>}
      </summary>
      <p>{S.backupSub}</p>
      <div>
        <button
          class="btn btn--paper"
          disabled={!book.invoices.length}
          onClick={() => {
            downloadFile(new File([JSON.stringify(book)], `Coody_Invoices_${today()}.json`, { type: "application/json" }));
            try {
              localStorage.setItem(BACKUP_KEY, String(book.seq));
            } catch {
              /* private mode */
            }
            setSaved(book.seq);
          }}
        >
          {S.backupGet}
        </button>
        <button class="btn btn--paper" onClick={() => file.current?.click()}>
          {S.backupPut}
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        class="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const el = e.currentTarget;
          const f = el.files?.[0];
          if (!f) return;
          const back = parseBook(await f.text());
          el.value = "";
          if (!back) return toast(S.backupBad);
          const next = mergeBooks(book, back);
          if (onBook(next)) toast(t(S.restored, { n: next.invoices.length - book.invoices.length }));
        }}
      />
    </details>
  );
}

/* ============================== the form ============================== */
/** Keeps what you typed (Arabic digits, "12.") and reports the number. */
function Amount({ label, value, onChange, cls = "" }: { label: string; value: number; onChange: (v: number) => void; cls?: string }) {
  const [txt, setTxt] = useState(value ? String(value) : "");
  useEffect(() => {
    if (parseAmount(txt) !== value) setTxt(value ? String(value) : "");
  }, [value]);
  return (
    <label class={`inv-field ${cls}`}>
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        dir="ltr"
        placeholder="0"
        maxLength={12}
        value={txt}
        onInput={(e) => {
          setTxt(e.currentTarget.value);
          onChange(parseAmount(e.currentTarget.value));
        }}
      />
    </label>
  );
}

function Form({ start, isNew, book, onBack, onDone }: { start: Invoice; isNew: boolean; book: Book; onBack: () => void; onDone: (i: Invoice, s: Shop) => void }) {
  const [inv, setInv] = useState(start);
  const [shopName, setShopName] = useState(book.shop.name);
  const askShop = !book.shop.name;
  const quick = useMemo(() => quickItems(book.invoices), []);
  const x = totals(inv);
  const set = (p: Partial<Invoice>) => setInv((i) => ({ ...i, ...p }));
  const setLine = (id: string, p: Partial<Line>) => setInv((i) => ({ ...i, lines: i.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) }));

  const addQuick = (name: string, price: number) => {
    vibrate(8);
    setInv((i) => {
      const same = i.lines.find((l) => l.name.trim() === name && l.price === price);
      if (same) return { ...i, lines: i.lines.map((l) => (l === same ? { ...l, qty: l.qty + 1 } : l)) };
      const blank = i.lines.find((l) => !l.name.trim() && !l.price);
      return { ...i, lines: blank ? i.lines.map((l) => (l === blank ? { ...l, name, price } : l)) : [...i.lines, newLine(name, price)] };
    });
  };
  const submit = (e: Event) => {
    e.preventDefault();
    if (!shopName.trim()) {
      toast(S.needShop);
      return document.querySelector<HTMLInputElement>(".inv-shop input")?.focus();
    }
    if (!usableLines(inv.lines).length) {
      toast(S.needItem);
      return document.querySelector<HTMLInputElement>(".inv-price input")?.focus();
    }
    vibrate(12);
    onDone(inv, { ...book.shop, name: shopName.trim() });
  };

  return (
    <form class="inv-form" onSubmit={submit} autocomplete="off">
      <Bar title={isNew ? S.newTitle : t(S.editTitle, { no: invoiceNo(inv.no) })} onBack={onBack} />
      {askShop && (
        <label class="inv-field inv-shop">
          <span>
            {S.shopName} <small>{S.shopOnce}</small>
          </span>
          <input type="text" maxLength={40} placeholder={S.shopPh} value={shopName} onInput={(e) => setShopName(e.currentTarget.value)} />
        </label>
      )}
      <div class="inv-two">
        <label class="inv-field">
          <span>{S.customer}</span>
          <input class="inv-customer" type="text" maxLength={60} placeholder={S.customerPh} value={inv.customer} onInput={(e) => set({ customer: e.currentTarget.value })} />
        </label>
        <label class="inv-field">
          <span>{S.phone}</span>
          <input type="tel" inputMode="tel" dir="ltr" maxLength={20} placeholder="010…" value={inv.phone} onInput={(e) => set({ phone: e.currentTarget.value })} />
        </label>
      </div>

      <h3 class="inv-h">{S.items}</h3>
      {quick.length > 0 && (
        <div class="inv-quick" role="group" aria-label={S.quick}>
          {quick.map((q) => (
            <button type="button" key={q.name} onClick={() => addQuick(q.name, q.price)}>
              + <bdi>{q.name}</bdi> <small>{money(q.price, "").trim()}</small>
            </button>
          ))}
        </div>
      )}
      <div class="inv-lines">
        {inv.lines.map((l) => (
          <div class="inv-line" key={l.id}>
            <input type="text" class="inv-name" aria-label={S.itemPh} maxLength={80} placeholder={S.itemPh} value={l.name} onInput={(e) => setLine(l.id, { name: e.currentTarget.value })} />
            {inv.lines.length > 1 && (
              <button type="button" class="inv-x" aria-label={S.remove} onClick={() => set({ lines: inv.lines.filter((y) => y.id !== l.id) })}>
                ×
              </button>
            )}
            <Amount cls="inv-price" label={S.price} value={l.price} onChange={(price) => setLine(l.id, { price })} />
            <div class="inv-field">
              <span>{S.qty}</span>
              <div class="inv-qty">
                <button type="button" aria-label={S.less} onClick={() => setLine(l.id, { qty: Math.max(1, l.qty - 1) })}>
                  −
                </button>
                <b>{l.qty}</b>
                <button type="button" aria-label={S.more} onClick={() => setLine(l.id, { qty: l.qty + 1 })}>
                  +
                </button>
              </div>
            </div>
            <b class="inv-line-sum">{l.price > 0 ? cash(lineTotal(l)) : ""}</b>
          </div>
        ))}
      </div>
      <button
        type="button"
        class="inv-add"
        onClick={() => {
          const l = newLine();
          set({ lines: [...inv.lines, l] });
          setTimeout(() => document.querySelector<HTMLInputElement>(".inv-line:last-child .inv-name")?.focus(), 40);
        }}
      >
        + {S.addItem}
      </button>

      <details class="inv-extras" open={!isNew && !!(inv.shipping || inv.discount || inv.paid)}>
        <summary>{S.extras}</summary>
        <div class="inv-three">
          <Amount label={S.shipping} value={inv.shipping} onChange={(shipping) => set({ shipping })} />
          <Amount label={S.discount} value={inv.discount} onChange={(discount) => set({ discount })} />
          <Amount label={S.deposit} value={inv.paid} onChange={(paid) => set({ paid })} />
        </div>
        <button type="button" class="inv-full" disabled={!x.total} onClick={() => set({ paid: x.total })}>
          ✅ {S.full}
        </button>
        <label class="inv-field">
          <span>{S.note}</span>
          <input type="text" maxLength={200} placeholder={S.notePh} value={inv.note} onInput={(e) => set({ note: e.currentTarget.value })} />
        </label>
      </details>

      <div class="inv-go">
        <span>
          {S.total}
          <b class="display">{cash(x.total)}</b>
        </span>
        <button class="btn btn--sun" type="submit">
          {isNew ? S.go : S.save}
        </button>
      </div>
    </form>
  );
}

function Bar({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div class="inv-bar">
      <h2 class="display">{title}</h2>
      <button type="button" onClick={onBack}>
        {S.back} ←
      </button>
    </div>
  );
}

/* ============================== the invoice is ready ============================== */
function Ready({ inv, book, toolId, onBack, onChange, onShop, onEdit, onAnother, onDelete }: { inv: Invoice; book: Book; toolId: string; onBack: () => void; onChange: (i: Invoice) => void; onShop: (s: Shop) => void; onEdit: () => void; onAnother: () => void; onDelete: () => void }) {
  const plus = usePlus().active;
  const { shop } = book;
  // a Plus look on an expired subscription falls back to the classic one
  const theme: ThemeId = plus || isDemo() ? inv.theme : "classic";
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const x = totals(inv);

  // drawn ahead of time, so the share sheet opens on the tap itself (iPhone insists on that)
  useEffect(() => {
    let alive = true;
    let made = "";
    setFailed(false);
    setFile(null);
    const timer = setTimeout(() => {
      renderInvoice({ ...inv, theme }, shop, { plus, host })
        .then((blob) => {
          if (!alive) return;
          made = URL.createObjectURL(blob);
          setFile(new File([blob], `Invoice_${String(inv.no).padStart(4, "0")}.png`, { type: "image/png" }));
          setUrl(made);
        })
        .catch(() => alive && setFailed(true));
    }, 120);
    return () => {
      alive = false;
      clearTimeout(timer);
      if (made) setTimeout(() => URL.revokeObjectURL(made), 2000);
    };
  }, [inv, shop, theme, plus]);

  const text = () =>
    [
      t(S.text.head, { no: invoiceNo(inv.no), shop: shop.name }),
      ...inv.lines.map((l) => t(S.text.line, { name: l.name || S.paper.noName, qty: l.qty, sum: cash(lineTotal(l)) })),
      ...(x.shipping ? [`${S.paper.shipping}: ${cash(x.shipping)}`] : []),
      ...(x.discount ? [`${S.paper.discount}: ${cash(x.discount)}`] : []),
      `${S.paper.total}: ${cash(x.total)}`,
      ...(x.paid && x.due ? [`${S.paper.paid}: ${cash(x.paid)}`, `${S.paper.due}: ${cash(x.due)}`] : []),
      ...(x.due && shop.pay ? [`${S.paper.payTo}: ${shop.pay}`] : []),
    ].join("\n");
  const remind = (msg: string) =>
    `https://wa.me/${waPhone(inv.phone)}?text=${encodeURIComponent(t(msg, { name: inv.customer, no: invoiceNo(inv.no), due: cash(x.due), pay: shop.pay ? t(S.payLine, { pay: shop.pay }) : "", shop: shop.name }))}`;
  const save = () => {
    if (!file) return;
    track("download_click", { tool: toolId });
    downloadFile(file);
  };

  return (
    <div class="inv-ready">
      <Bar title={S.ready} onBack={onBack} />
      <div class={`inv-paper ${file ? "" : "is-drawing"}`} aria-busy={!file && !failed}>
        {url && <img src={url} alt={text()} />}
        {!url && !failed && <p>{S.drawing}</p>}
        {failed && <p role="alert">⚠️ {S.drawFail}</p>}
      </div>

      <button
        class="btn btn--ok btn--giant inv-share"
        disabled={!file}
        onClick={async () => {
          if (!file) return;
          track("share_click", { tool: toolId, what: "invoice" });
          if (!canShareFile(file)) return save();
          if ((await shareFile(file, shop.name)) === "failed") save();
        }}
      >
        <span>
          {S.share}
          <small>{S.shareSub}</small>
        </span>
      </button>
      <div class="inv-two">
        <button class="btn btn--paper" disabled={!file} onClick={save}>
          {S.download}
        </button>
        <button
          class="btn btn--paper"
          onClick={async () => {
            if (await copyText(text())) toast(S.copied);
          }}
        >
          {S.copyText}
        </button>
      </div>

      {x.due > 0 && (
        <section class="inv-panel inv-owes">
          <p>
            {S.paper.due} <b class="display">{cash(x.due)}</b>
          </p>
          <button
            class="btn btn--sun"
            onClick={() => {
              onChange({ ...inv, paid: x.total });
              confetti(40);
              toast(S.paidToast);
            }}
          >
            {S.markPaid}
          </button>
          <div class="inv-remind">
            <span>{S.remind}</span>
            <a href={remind(S.softMsg)} target="_blank" rel="noopener" onClick={() => track("share_click", { tool: toolId, what: "remind_soft" })}>
              {S.soft}
            </a>
            <a href={remind(S.funMsg)} target="_blank" rel="noopener" onClick={() => track("share_click", { tool: toolId, what: "remind_fun" })}>
              {S.fun}
            </a>
          </div>
        </section>
      )}

      <section class="inv-panel">
        <h3 class="inv-h">{S.look}</h3>
        <div class="inv-looks" role="radiogroup" aria-label={S.look}>
          {(["classic", "royal", "poster"] as const).map((id) => (
            <button
              type="button"
              role="radio"
              key={id}
              aria-checked={theme === id}
              class={`look-${id}`}
              onClick={() => {
                if (id !== "classic" && !isDemo() && !gatePerk(S.lookPerk)) return;
                onChange({ ...inv, theme: id });
              }}
            >
              <i />
              {S.looks[id]}
            </button>
          ))}
        </div>
      </section>

      <ShopPanel shop={shop} plus={plus} onShop={onShop} />

      <button class="btn" onClick={onAnother}>
        + {S.another}
      </button>
      <div class="inv-minor">
        <button type="button" onClick={onEdit}>
          ✏️ {S.edit}
        </button>
        <button type="button" onClick={onDelete}>
          🗑️ {S.del}
        </button>
      </div>
    </div>
  );
}

function ShopPanel({ shop, plus, onShop }: { shop: Shop; plus: boolean; onShop: (s: Shop) => void }) {
  const [form, setForm] = useState(shop);
  const pick = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const field = (k: "name" | "phone" | "pay", label: string, max: number, ph = "", dir?: "ltr") => (
    <label class="inv-field">
      <span>{label}</span>
      <input type="text" dir={dir ?? "auto"} maxLength={max} placeholder={ph} value={form[k]} onInput={(e) => setForm({ ...form, [k]: e.currentTarget.value })} />
    </label>
  );
  return (
    <details class="inv-panel" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary class="inv-h">{S.shop}</summary>
      {field("name", S.shopName, 40)}
      {field("phone", S.shopPhone, 20, "010…", "ltr")}
      {field("pay", S.pay, 60, S.payPh)}
      <div class="inv-logo">
        {plus && form.logo && <img src={form.logo} alt={S.logo} />}
        <button type="button" class="btn btn--paper" onClick={() => gatePerk(S.logoPerk) && pick.current?.click()}>
          {plus && form.logo ? S.logoPick : S.logo}
        </button>
        {plus && form.logo && (
          <button type="button" class="link-btn" onClick={() => setForm({ ...form, logo: undefined })}>
            {S.logoRemove}
          </button>
        )}
      </div>
      <input
        ref={pick}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        class="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={async (e) => {
          const el = e.currentTarget;
          const f = el.files?.[0];
          if (!f) return;
          try {
            const logo = await smallLogo(f);
            setForm((o) => ({ ...o, logo }));
          } catch {
            toast(S.logoBad);
          }
          el.value = "";
        }}
      />
      <button
        type="button"
        class="btn btn--sun"
        onClick={() => {
          if (!form.name.trim()) return toast(S.needShop);
          onShop({ ...form, name: form.name.trim(), phone: form.phone.trim(), pay: form.pay.trim() });
          setOpen(false);
          document.querySelector(".inv-paper")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      >
        {S.done}
      </button>
    </details>
  );
}

/** Shrunk to 320px so it fits in the phone's small storage. */
async function smallLogo(f: File): Promise<string> {
  const bmp = await createImageBitmap(f);
  const k = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(bmp.width * k));
  cv.height = Math.max(1, Math.round(bmp.height * k));
  cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
  return cv.toDataURL("image/png");
}

/* ============================== demo mode (screen recordings): fake shop, nothing is saved ============================== */
function demoBook(): Book {
  const now = Date.now();
  const make = (no: number, daysAgo: number, customer: string, lines: [string, number, number][], paid: number): Invoice => ({
    id: `demo${no}`, no, at: now - daysAgo * 864e5, customer, phone: "", shipping: 60, discount: 0, paid, note: "", theme: "royal",
    lines: lines.map(([name, price, qty], i) => ({ id: String(i), name, price, qty })),
  });
  return {
    shop: { name: "متجر نور", phone: "", pay: "noor@instapay" },
    seq: 26,
    invoices: [make(26, 0, "سارة", [["شنطة كروس", 420, 1]], 480), make(25, 0, "كريم", [["محفظة جلد", 260, 2]], 200), make(24, 2, "ليلى", [["طرحة شيفون", 150, 3]], 510)],
  };
}

async function playDemo() {
  const type = async (sel: string, text: string) => {
    const el = document.querySelector<HTMLInputElement>(sel);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    for (let i = 1; i <= text.length; i++) {
      el.value = text.slice(0, i);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      await wait(85);
    }
    await wait(250);
  };
  await tap(document.querySelector(".inv-new"));
  await type(".inv-customer", "منة");
  await tap(document.querySelector(".inv-quick button"), 400);
  await tap(document.querySelector(".inv-add"), 400);
  await type(".inv-line:last-child .inv-name", "طرحة شيفون");
  await type(".inv-line:last-child .inv-price input", "150");
  await tap(document.querySelector(".inv-line:last-child .inv-qty button:last-child"), 500);
  await tap(document.querySelector(".inv-go .btn"), 1600);
  document.querySelector(".inv-paper")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
