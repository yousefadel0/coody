// فاتورة في 20 ثانية: the notebook (who owes what) → the form → the ready invoice.
import "./invoice.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { duo } from "../../duo/store";
import { track } from "../../lib/analytics";
import { rememberRun } from "../../lib/memory";
import { canShareFile, copyImage, copyText, downloadFile, printImage, shareFile } from "../../lib/share";
import { toast } from "../../lib/toast";
import { today } from "../../lib/format";
import { confetti, vibrate } from "../../lib/fx";
import { isDemo, tap } from "../../lib/demo";
import { gateMonthly, gatePerk, monthLeft, recordMonthUse, usePlus } from "../../plus/state";
import { money, parseAmount } from "../split/calc";
import { renderInvoice } from "./draw";
import { cleanId, newKey, okId, photoUrl, publishShop, removeShop, SHOP_MAX, shopHash, uploadPhoto } from "./shoplink";
import { findCustomers, norm, parseCatalog, parseOrder, type Customer, type Order } from "./order";
import { dashboard, emptyBook, invoiceNo, isOpen, lineTotal, mergeBooks, parseBook, products, shortDate, totals, usableLines, waPhone, type Book, type Invoice, type Line, type Shop, type Status, type ThemeId } from "./model";

const S = ar.invoice;
const M = ar.shop;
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

type View = { at: "book" } | { at: "form"; draft: Invoice; isNew: boolean; message?: string } | { at: "ready"; id: string };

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
  /** message: undefined = plain form, "" = open the paste box, text = fill from it. like = repeat that order. */
  const start = (message?: string, like?: Invoice) => {
    if (!demo && !gateMonthly(tool.id)) return;
    vibrate(8);
    const theme = book.invoices[0]?.theme ?? "classic";
    go({
      at: "form",
      isNew: true,
      message,
      draft: { id: uid(), no: book.seq + 1, at: Date.now(), customer: like?.customer ?? "", phone: like?.phone ?? "", ...(like?.address ? { address: like.address } : {}), lines: like ? like.lines.map((l) => ({ ...l, id: uid() })) : [newLine()], shipping: like?.shipping ?? book.shop.shipping ?? 0, discount: 0, paid: 0, note: book.invoices[0]?.note ?? "", theme },
    });
  };
  const startPaste = async () => {
    if (!demo && !gateMonthly(tool.id)) return;
    start(demo ? DEMO_MESSAGE : await readClipboard());
  };
  const patch = (inv: Invoice) => commit({ ...book, invoices: book.invoices.map((i) => (i.id === inv.id ? inv : i)) });

  const finish = (inv: Invoice, shop: Shop, isNew: boolean) => {
    const clean = { ...inv, customer: inv.customer.trim(), note: inv.note.trim(), address: inv.address?.trim() || undefined, lines: usableLines(inv.lines), paid: totals(inv).paid };
    commit({ ...book, shop, seq: Math.max(book.seq, clean.no), invoices: isNew ? [clean, ...book.invoices] : book.invoices.map((i) => (i.id === clean.id ? clean : i)) });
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
        <Form key={view.draft.id} start={view.draft} isNew={view.isNew} message={view.message} book={book} onBack={() => go(view.isNew ? { at: "book" } : { at: "ready", id: view.draft.id })} onDone={(i, s) => finish(i, s, view.isNew)} />
      ) : open ? (
        <Ready
          inv={open}
          book={book}
          toolId={tool.id}
          onBack={() => go({ at: "book" })}
          onChange={patch}
          onShop={(shop) => commit({ ...book, shop })}
          onEdit={() => go({ at: "form", draft: open, isNew: false })}
          onAnother={() => start()}
          onRepeat={() => start(undefined, open)}
          onDelete={() => {
            if (!confirm(t(S.delAsk, { no: invoiceNo(open.no) }))) return;
            commit({ ...book, invoices: book.invoices.filter((i) => i.id !== open.id) });
            go({ at: "book" });
          }}
        />
      ) : (
        <BookView book={book} demo={demo} toolId={tool.id} promise={tool.promiseAr} onNew={() => start()} onPaste={startPaste} onOpen={(id) => go({ at: "ready", id })} onBook={commit} />
      )}
    </div>
  );
}

/* ============================== the notebook ============================== */
function BookView({ book, demo, toolId, promise, onNew, onPaste, onOpen, onBook }: { book: Book; demo: boolean; toolId: string; promise?: string; onNew: () => void; onPaste: () => void; onOpen: (id: string) => void; onBook: (b: Book) => boolean }) {
  usePlus(); // re-render when Plus switches on
  const [tab, setTab] = useState<"all" | "open" | "owed">("all");
  const [shown, setShown] = useState(30);
  const d = dashboard(book.invoices);
  const list = book.invoices.filter((i) => tab === "all" || (tab === "open" ? isOpen(i) : i.status !== "returned" && totals(i).due > 0));
  const opened = book.invoices.filter(isOpen).length;
  const follows = book.invoices.some((i) => i.status);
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
          <button type="button" class="inv-dash-side" onClick={() => setTab("owed")}>
            <span>{S.due}</span>
            <b class="display">{d.due ? cash(d.due) : S.none}</b>
            {d.owing > 0 && <small>{t(S.owing, { n: d.owing })}</small>}
          </button>
        </div>
      )}

      {d.count < 5 && !(book.catalog.length && book.shop.link && d.count) && (
        <ol class="inv-start" aria-label={S.steps}>
          {(
            [
              [S.step1, !!book.catalog.length, () => reveal(".inv-catalog")],
              [S.step2, !!book.shop.link, () => reveal(book.catalog.length ? ".inv-mini" : ".inv-catalog")],
              [S.step3, d.count > 0, onPaste],
            ] as const
          ).map(([label, done, go], i) => (
            <li key={label} class={done ? "is-done" : ""}>
              <button type="button" onClick={go}>
                <i>{done ? "✓" : i + 1}</i>
                {label}
              </button>
            </li>
          ))}
        </ol>
      )}

      <button class="btn btn--giant btn--shine inv-new" onClick={onNew}>
        + {S.create}
      </button>
      <button class="inv-paste" onClick={onPaste}>
        <b>📋 {S.paste}</b>
        <small>{S.pasteSub}</small>
      </button>
      <MiniShop book={book} demo={demo} toolId={toolId} onBook={onBook} />
      <Catalog key={book.catalog.length} book={book} onBook={onBook} />
      {!demo && left <= 5 && <p class="inv-left">{t(S.left, { n: left })}</p>}

      {d.count === 0 ? (
        <p class="inv-empty">☕ {S.empty}</p>
      ) : (
        <>
          <div class="seg inv-filter" role="radiogroup" aria-label={S.back}>
            <button type="button" role="radio" aria-checked={tab === "all"} onClick={() => setTab("all")}>
              {S.all} ({d.count})
            </button>
            {follows && (
              <button type="button" role="radio" aria-checked={tab === "open"} onClick={() => setTab("open")}>
                {S.openTab} ({opened})
              </button>
            )}
            <button type="button" role="radio" aria-checked={tab === "owed"} onClick={() => setTab("owed")}>
              {S.owed} ({d.owing})
            </button>
          </div>
          {list.length === 0 && <p class="inv-empty">{tab === "open" ? S.noOpen : S.noOwed}</p>}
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
                        {i.status && i.status !== "returned" && <i class={`inv-st st-${i.status}`}>{S.status[i.status]}</i>}
                      </small>
                    </span>
                    <span class="inv-sum">
                      <b class="display">{cash(x.total)}</b>
                      {i.status === "returned" ? <em class="is-back">{S.status.returned}</em> : <em class={x.due ? "is-due" : ""}>{x.due ? t(S.dueChip, { n: cash(x.due) }) : S.paid}</em>}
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

/** Opens a panel and brings it into view. */
function reveal(sel: string) {
  const el = document.querySelector<HTMLDetailsElement>(sel);
  if (!el) return;
  el.open = true;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
}

/** The seller's side of the mini shop: publish once, share one short link, and prices follow by themselves. */
function MiniShop({ book, demo, toolId, onBook }: { book: Book; demo: boolean; toolId: string; onBook: (b: Book) => boolean }) {
  const { shop } = book;
  const link = shop.link;
  const [name, setName] = useState(shop.name);
  const [phone, setPhone] = useState(shop.phone);
  const [id, setId] = useState(() => cleanId(shop.name));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const hash = useMemo(() => shopHash(shop, book.catalog), [shop, book.catalog]);
  const latest = useRef(book);
  latest.current = book;
  const queue = useRef<Promise<unknown>>(Promise.resolve()); // one update at a time, so an older one never lands last
  const url = `${location.origin}/s/${link?.id ?? ""}`;

  const send = (to: Shop, l: { id: string; key: string }) => {
    const run = queue.current.then(() => sendNow(to, l));
    queue.current = run;
    return run;
  };
  const sendNow = async (to: Shop, l: { id: string; key: string }) => {
    const now = shopHash(to, latest.current.catalog);
    setBusy(true);
    setFailed(false);
    const res = demo ? "ok" : await publishShop(l.id, l.key, now);
    setBusy(false);
    if (res === "ok") onBook({ ...latest.current, shop: { ...to, link: { ...l, sent: now } } });
    else setFailed(true);
    return res;
  };
  // a price, an item, the name or the number changed: the page follows without being asked
  useEffect(() => {
    if (link && hash && hash !== link.sent) void send(shop, { id: link.id, key: link.key });
  }, [hash]);

  const publish = async () => {
    if (!name.trim()) return toast(S.needShop);
    if (!waPhone(phone)) return toast(M.badNumber);
    const want = id.replace(/-+$/, "");
    if (!okId(want)) return toast(M.badId);
    const res = await send({ ...shop, name: name.trim(), phone: phone.trim() }, { id: want, key: newKey() });
    if (res === "ok") track("tool_run", { tool: toolId, what: "shop_link" });
    else toast(res === "taken" ? t(M.taken, { id: want }) : M.failed, 6000);
  };
  const close = async () => {
    if (!link || !confirm(M.closeAsk)) return;
    setBusy(true);
    const res = demo ? "ok" : await removeShop(link.id, link.key);
    setBusy(false);
    if (res === "failed") return toast(M.failed, 6000);
    const { link: _gone, ...rest } = latest.current.shop;
    onBook({ ...latest.current, shop: rest });
    toast(M.closed);
  };

  return (
    <details class="inv-panel inv-mini">
      <summary>
        🛍️ {M.panel} <em>{M.trial}</em>
      </summary>
      {link ? (
        <>
          <p>{M.live}</p>
          <p class="inv-url" dir="ltr">
            {location.host}/s/<b>{link.id}</b>
          </p>
          {busy ? (
            <p role="status">{M.updating}</p>
          ) : !hash ? (
            <p class="inv-bad">{M.noItems}</p>
          ) : (
            failed && (
              <p class="inv-bad" role="alert">
                {M.stale}{" "}
                <button type="button" class="link-btn" onClick={() => void send(shop, { id: link.id, key: link.key })}>
                  {M.retry}
                </button>
              </p>
            )
          )}
          <a class="btn btn--ok" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(t(M.shareText, { shop: shop.name, url }))}`} onClick={() => track("share_click", { tool: toolId, what: "shop_link" })}>
            {M.share}
          </a>
          <div class="inv-two">
            <button
              type="button"
              class="btn btn--paper"
              onClick={async () => {
                if (await copyText(url)) toast(M.copied);
                track("share_click", { tool: toolId, what: "shop_copy" });
              }}
            >
              {M.copy}
            </button>
            <a class="btn btn--paper" target="_blank" rel="noopener" href={demo ? `/s#${hash}` : url}>
              {M.look}
            </a>
          </div>
          {!demo && <Photos book={book} link={link} onPhoto={(name, photo) => onBook({ ...latest.current, catalog: latest.current.catalog.map((p) => (p.name === name ? { ...p, photo } : p)) })} />}
          <p>{M.panelSub}</p>
          {book.catalog.length > SHOP_MAX && <p class="inv-bad">{t(M.tooMany, { n: SHOP_MAX })}</p>}
          <button type="button" class="link-btn" disabled={busy} onClick={close}>
            {M.close}
          </button>
        </>
      ) : !book.catalog.length ? (
        <>
          <p>{M.panelSub}</p>
          <p class="inv-bad">{M.needCatalog}</p>
        </>
      ) : (
        <>
          <p>{M.panelSub}</p>
          <label class="inv-field">
            <span>{S.shopName}</span>
            <input type="text" maxLength={40} placeholder={S.shopPh} value={name} onInput={(e) => setName(e.currentTarget.value)} />
          </label>
          <label class="inv-field">
            <span>{M.waNumber}</span>
            <input type="tel" inputMode="tel" dir="ltr" maxLength={20} placeholder="010…" value={phone} onInput={(e) => setPhone(e.currentTarget.value)} />
          </label>
          <label class="inv-field">
            <span>{M.linkName}</span>
            <input
              type="text"
              dir="ltr"
              maxLength={30}
              autocapitalize="none"
              autocomplete="off"
              spellcheck={false}
              placeholder="noor-store"
              value={id}
              onInput={(e) => {
                const v = cleanId(e.currentTarget.value);
                e.currentTarget.value = v; // Arabic letters and spaces never stick
                setId(v);
              }}
            />
            <small class="inv-hint" dir="ltr">
              {location.host}/s/{id || "noor-store"}
            </small>
          </label>
          <button type="button" class="btn btn--sun" disabled={busy} onClick={publish}>
            {busy ? M.making : M.make}
          </button>
          <p>🔒 {M.privacy}</p>
        </>
      )}
    </details>
  );
}

function Photos({ book, link, onPhoto }: { book: Book; link: { id: string; key: string }; onPhoto: (name: string, photo: string) => void }) {
  const [busy, setBusy] = useState<string[]>([]);
  const pick = async (name: string, f: File) => {
    setBusy((b) => [...b, name]);
    try {
      const res = await uploadPhoto(link.id, link.key, await squarePhoto(f));
      if (typeof res === "object") onPhoto(name, res.photo);
      else toast(res === "limit" ? M.photoLimit : M.photoFail, 6000);
    } catch {
      toast(M.photoBad, 6000);
    }
    setBusy((b) => b.filter((x) => x !== name));
  };
  return (
    <div class="inv-photos">
      <h3 class="inv-h">📸 {M.photos}</h3>
      <p>{M.photosSub}</p>
      <div>
        {book.catalog.slice(0, SHOP_MAX).map((p) => (
          <label key={p.name} class={busy.includes(p.name) ? "is-busy" : ""}>
            <span>{p.photo ? <img src={photoUrl(link.id, p.photo)} alt="" loading="lazy" /> : "+"}</span>
            <bdi>{p.name}</bdi>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="sr-only"
              aria-label={t(M.photoAdd, { name: p.name })}
              disabled={busy.includes(p.name)}
              onChange={(e) => {
                const el = e.currentTarget;
                const f = el.files?.[0];
                if (f) void pick(p.name, f);
                el.value = "";
              }}
            />
          </label>
        ))}
      </div>
      <p>💡 {M.photosTip}</p>
    </div>
  );
}

/** Middle square, 560px, about 50 KB: sharp on a phone and quick on a slow line. */
async function squarePhoto(f: File): Promise<Blob> {
  const bmp = await createImageBitmap(f);
  const side = Math.min(bmp.width, bmp.height);
  const cv = document.createElement("canvas");
  for (const [px, q] of [[560, 0.84], [560, 0.7], [560, 0.55], [440, 0.6], [360, 0.5]] as const) {
    cv.width = cv.height = px;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#fff"; // see-through PNGs would turn black
    c.fillRect(0, 0, px, px);
    c.imageSmoothingQuality = "high";
    c.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, px, px);
    const out = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/jpeg", q));
    if (out && out.size <= 55_000) return out;
  }
  throw new Error("photo");
}

/** The price list: a plain text box, because typing or pasting lines beats filling a table on a phone. */
function Catalog({ book, onBook }: { book: Book; onBook: (b: Book) => boolean }) {
  const all = products(book);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => (book.catalog.length ? book.catalog : all).map((p) => `${p.name} ${p.price}`).join("\n"));
  const [ship, setShip] = useState(book.shop.shipping ?? 0);
  const { items, bad } = parseCatalog(text);
  return (
    <details class="inv-panel inv-catalog" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        🏷️ {S.catalog} {book.catalog.length > 0 && <em>{t(S.catalogCount, { n: book.catalog.length })}</em>}
        {!book.catalog.length && <small>{S.catalogNudge}</small>}
      </summary>
      <p>{S.catalogSub}</p>
      <textarea rows={6} dir="rtl" aria-label={S.catalog} placeholder={S.catalogPh} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      {bad.length > 0 && <p class="inv-bad">⚠️ {t(S.catalogBad, { list: bad.slice(0, 3).join("، ") })}</p>}
      <Amount label={S.catalogShip} value={ship} onChange={setShip} />
      <button
        type="button"
        class="btn btn--sun"
        onClick={() => {
          const shop = { ...book.shop };
          if (ship > 0) shop.shipping = ship;
          else delete shop.shipping;
          // photos stay with their product; a renamed one keeps its photo when the list has the same length
          const old = new Map(book.catalog.map((p) => [norm(p.name), p.photo]));
          const catalog = items.map((p, i) => {
            const photo = old.has(norm(p.name)) ? old.get(norm(p.name)) : items.length === book.catalog.length && !items.some((x) => norm(x.name) === norm(book.catalog[i].name)) ? book.catalog[i].photo : undefined;
            return photo ? { ...p, photo } : p;
          });
          if (!onBook({ ...book, shop, catalog })) return;
          toast(S.catalogSaved);
          setOpen(false);
        }}
      >
        {S.catalogSave} ({t(S.catalogCount, { n: items.length })})
      </button>
    </details>
  );
}

/** "" when the browser won't share the clipboard (Instagram's browser, or the person said no): we open a box instead. */
async function readClipboard(): Promise<string> {
  try {
    return (await navigator.clipboard.readText()).trim();
  } catch {
    return "";
  }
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
function Amount({ label, value, onChange, cls = "", hint, onPct }: { label: string; value: number; onChange: (v: number) => void; cls?: string; hint?: string; onPct?: () => void }) {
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
          if (/[%٪]/.test(e.currentTarget.value)) onPct?.();
        }}
      />
      {hint && <small class="inv-hint">{hint}</small>}
    </label>
  );
}

function Form({ start, isNew, message, book, onBack, onDone }: { start: Invoice; isNew: boolean; message?: string; book: Book; onBack: () => void; onDone: (i: Invoice, s: Shop) => void }) {
  const stock = useMemo(() => products(book), []);
  // pasted from the notebook screen: arrives already filled
  const [first] = useState(() => (message ? parseOrder(message, stock, book.invoices) : null));
  const [inv, setInv] = useState(() => (first ? fill(start, first) : start));
  const [order, setOrder] = useState<Order | null>(first);
  const [msg, setMsg] = useState(message ?? "");
  const [box, setBox] = useState(message === "");
  const [who, setWho] = useState<Customer[]>([]);
  const [known, setKnown] = useState<Customer | null>(null);
  const [shopName, setShopName] = useState(book.shop.name);
  const askShop = !book.shop.name;
  const quick = stock.slice(0, 12);
  const x = totals(inv);
  const set = (p: Partial<Invoice>) => setInv((i) => ({ ...i, ...p }));
  const setLine = (id: string, p: Partial<Line>) => setInv((i) => ({ ...i, lines: i.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) }));

  const readMessage = (text: string) => {
    const o = parseOrder(text, stock, book.invoices);
    setOrder(o);
    setInv((i) => fill(i, o));
    setBox(false);
    vibrate(12);
  };
  const addQuick = (name: string, price: number, qty = 1) => {
    vibrate(8);
    setInv((i) => {
      const same = i.lines.find((l) => l.name.trim() === name && l.price === price);
      if (same) return { ...i, lines: i.lines.map((l) => (l === same ? { ...l, qty: l.qty + qty } : l)) };
      const blank = i.lines.find((l) => !l.name.trim() && !l.price);
      return { ...i, lines: blank ? i.lines.map((l) => (l === blank ? { ...l, name, price, qty } : l)) : [...i.lines, { ...newLine(name, price), qty }] };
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
      {isNew && !box && (
        <button
          type="button"
          class="inv-paste"
          onClick={async () => {
            const text = isDemo() ? DEMO_MESSAGE : await readClipboard();
            setMsg(text);
            if (text) readMessage(text);
            else setBox(true);
          }}
        >
          <b>📋 {S.paste}</b>
          {!order && <small>{S.pasteSub}</small>}
        </button>
      )}
      {box && (
        <div class="inv-panel inv-box">
          <label class="inv-field">
            <span>{S.pasteBox}</span>
            <textarea rows={5} dir="auto" autofocus placeholder={S.pastePh} value={msg} onInput={(e) => setMsg(e.currentTarget.value)} />
          </label>
          <div class="inv-two">
            <button type="button" class="btn btn--sun" disabled={!msg.trim()} onClick={() => readMessage(msg)}>
              {S.pasteGo}
            </button>
            <button type="button" class="btn btn--paper" onClick={() => setBox(false)}>
              {S.pasteClose}
            </button>
          </div>
        </div>
      )}
      {order && !box && (
        <div class="inv-found" role="status">
          <blockquote dir="auto">{msg}</blockquote>
          <p>{foundText(order)}</p>
          {!!order.shop?.missing.length && <p class="inv-bad">⚠️ {t(S.foundMissing, { list: order.shop.missing.join("، ") })}</p>}
          {!!order.shop?.total && !order.shop.missing.length && order.shop.total !== Math.round((x.sub + x.shipping) * 100) / 100 && <p class="inv-bad">⚠️ {t(S.foundPrice, { saw: cash(order.shop.total), now: cash(x.sub + x.shipping) })}</p>}
          {order.ask.map((a) => (
            <div class="inv-ask" key={a.word}>
              <b>{t(S.which, { word: a.word })}</b>
              <div class="inv-quick">
                {a.options.map((p) => (
                  <button
                    type="button"
                    key={p.name}
                    onClick={() => {
                      addQuick(p.name, p.price, a.qty);
                      setOrder({ ...order, ask: order.ask.filter((x) => x !== a), lines: [...order.lines, { ...p, qty: a.qty }] });
                    }}
                  >
                    <bdi>{p.name}</bdi> <small>{money(p.price, "").trim()}</small>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div class="inv-two">
        <label class="inv-field">
          <span>{S.customer}</span>
          <input class="inv-customer" type="text" maxLength={60} placeholder={S.customerPh} value={inv.customer} onInput={(e) => {
              const v = e.currentTarget.value;
              set({ customer: v });
              setKnown(null);
              setWho(isNew ? findCustomers(book.invoices, v) : []);
            }}
          />
        </label>
        <label class="inv-field">
          <span>{S.phone}</span>
          <input type="tel" inputMode="tel" dir="ltr" maxLength={20} placeholder="010…" value={inv.phone} onInput={(e) => set({ phone: e.currentTarget.value })} />
        </label>
      </div>

      {who.length > 0 && (
        <div class="inv-quick inv-known" role="group" aria-label={S.known}>
          {who.map((c) => (
            <button
              type="button"
              key={c.last.id}
              onClick={() => {
                set({ customer: c.name, phone: c.phone });
                setKnown(c);
                setWho([]);
              }}
            >
              👤 <bdi>{c.name}</bdi> {c.phone && <small dir="ltr">…{c.phone.slice(-4)}</small>}
            </button>
          ))}
        </div>
      )}
      {known && !usableLines(inv.lines).length && (
        <button
          type="button"
          class="inv-add"
          onClick={() => {
            set({ lines: known.last.lines.map((l) => ({ ...l, id: uid() })), shipping: known.last.shipping });
            setKnown(null);
          }}
        >
          ↻ {S.repeat}: <bdi>{known.last.lines.map((l) => l.name || S.paper.noName).join("، ").slice(0, 60)}</bdi>
        </button>
      )}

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
        <summary>
          {S.extras}
          {inv.shipping > 0 && (
            <small>
              {" "}
              · {S.shipping} {cash(inv.shipping)}
            </small>
          )}
        </summary>
        <div class="inv-three">
          <Amount label={S.shipping} value={inv.shipping} onChange={(shipping) => set({ shipping })} />
          <div class="inv-off">
            <Amount label={S.discount} value={inv.discount} hint={inv.discountPct && x.discount ? t(S.discountIs, { n: cash(x.discount) }) : undefined} onChange={(discount) => set({ discount })} onPct={() => set({ discountPct: true })} />
            <div class="inv-unit" role="radiogroup" aria-label={S.discountUnit}>
              {[false, true].map((pct) => (
                <button type="button" role="radio" key={String(pct)} aria-checked={!!inv.discountPct === pct} onClick={() => set({ discountPct: pct })}>
                  {pct ? "%" : S.sym}
                </button>
              ))}
            </div>
          </div>
          <Amount label={S.deposit} value={inv.paid} hint={S.depositHint} onChange={(paid) => set({ paid })} />
        </div>
        <button type="button" class="inv-full" disabled={!x.total} onClick={() => set({ paid: x.total })}>
          ✅ {S.full}
        </button>
        <label class="inv-field">
          <span>{S.address}</span>
          <input type="text" maxLength={260} placeholder={S.addressPh} value={inv.address ?? ""} onInput={(e) => set({ address: e.currentTarget.value })} />
        </label>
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

/** What the message said goes in; what it didn't say stays as it was. */
function fill(inv: Invoice, o: Order): Invoice {
  const names = new Set(o.lines.map((l) => l.name));
  const kept = inv.lines.filter((l) => (l.name.trim() || l.price) && !names.has(l.name.trim()));
  const lines = [...kept, ...o.lines.map((l) => ({ ...newLine(l.name, l.price), qty: l.qty }))];
  return { ...inv, customer: o.customer || inv.customer, phone: o.phone || inv.phone, lines: lines.length ? lines : [newLine()], ...(o.shop ? { status: "new" as const, address: o.shop.address || inv.address } : {}) };
}
function foundText(o: Order): string {
  const k = o.lines.length;
  const list = [o.customer && S.foundName, o.phone && S.foundPhone, o.shop?.address && S.foundAddress, k && (k === 1 ? S.foundItem : t(S.foundItems, { n: k }))].filter(Boolean).join("، ");
  if (!list) return o.ask.length ? "" : S.foundNothing;
  return t(S.found, { list }) + (k || o.ask.length || o.shop ? "" : ` ${S.foundNone}`);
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
function Ready({ inv, book, toolId, onBack, onChange, onShop, onEdit, onAnother, onRepeat, onDelete }: { inv: Invoice; book: Book; toolId: string; onBack: () => void; onChange: (i: Invoice) => void; onShop: (s: Shop) => void; onEdit: () => void; onAnother: () => void; onRepeat: () => void; onDelete: () => void }) {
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
      ...(inv.address ? [`📍 ${inv.address}`] : []),
      ...inv.lines.map((l) => t(S.text.line, { name: l.name || S.paper.noName, qty: l.qty, sum: cash(lineTotal(l)) })),
      ...(x.shipping ? [`${S.paper.shipping}: ${cash(x.shipping)}`] : []),
      ...(x.discount ? [`${S.paper.discount}${inv.discountPct ? ` ${inv.discount}%` : ""}: ${cash(x.discount)}`] : []),
      `${S.paper.total}: ${cash(x.total)}`,
      ...(x.paid && x.due ? [`${S.paper.paid}: ${cash(x.paid)}`, `${S.paper.due}: ${cash(x.due)}`] : []),
      ...(x.due && shop.pay ? [`${S.paper.payTo}: ${shop.pay}`] : []),
    ].join("\n");
  const wa = (msg: string) => `https://wa.me/${waPhone(inv.phone)}?text=${encodeURIComponent(msg)}`;
  const remind = (msg: string) =>
    wa(t(msg, { name: inv.customer, no: invoiceNo(inv.no), due: cash(x.due), pay: shop.pay ? t(S.payLine, { pay: shop.pay }) : "", shop: shop.name }));
  // Phones: the share sheet sends the picture itself (a wa.me link can't carry one).
  // Computers: copy the picture and open the customer's chat, so it only needs a paste.
  const phoneLike = matchMedia("(pointer: coarse)").matches;
  const [sent, setSent] = useState("");
  const send = async () => {
    if (!file) return;
    track("share_click", { tool: toolId, what: "invoice" });
    if (phoneLike) {
      if (!canShareFile(file) || (await shareFile(file, shop.name)) === "failed") save();
      return;
    }
    const copied = await copyImage(file);
    if (!copied) save();
    setSent(copied ? S.pasteNow : S.attachNow);
    const to = waPhone(inv.phone);
    window.open(to ? `https://wa.me/${to}` : "https://web.whatsapp.com/", "_blank", "noopener");
  };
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
        onClick={send}
      >
        <span>
          {S.share}
          <small>{phoneLike ? t(S.shareSub, { name: inv.customer || S.shareAny }) : S.shareSubPc}</small>
        </span>
      </button>
      {sent && (
        <p class="inv-sent" role="status">
          {sent}
        </p>
      )}
      <div class="inv-three inv-more">
        <button
          class="btn btn--paper"
          disabled={!url}
          onClick={async () => {
            track("share_click", { tool: toolId, what: "print" });
            if (!(await printImage(url))) toast(S.printNo, 6000);
          }}
        >
          🖨️ {S.print}
        </button>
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
      {waPhone(inv.phone) && (
        <a class="inv-watext" href={wa(text())} target="_blank" rel="noopener" onClick={() => track("share_click", { tool: toolId, what: "invoice_text" })}>
          💬 {t(S.waText, { name: inv.customer || S.shareAny })}
        </a>
      )}

      <Follow inv={inv} shop={shop} link={wa} onChange={onChange} />

      {x.due > 0 && inv.status !== "returned" && (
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
        <button type="button" onClick={onRepeat}>
          ↻ {S.repeatBtn}
        </button>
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

/** One tap per step, and one more to tell the customer. */
function Follow({ inv, shop, link, onChange }: { inv: Invoice; shop: Shop; link: (msg: string) => string; onChange: (i: Invoice) => void }) {
  const x = totals(inv);
  const st = inv.status;
  const msg = st === "confirmed" || st === "delivered" ? S.statusMsg[st] : st === "shipped" ? (x.due ? S.statusMsg.shipped : S.statusMsg.shippedPaid) : "";
  const set = (s: Status) => {
    vibrate(8);
    onChange({ ...inv, status: s });
  };
  return (
    <section class="inv-panel inv-follow">
      <h3 class="inv-h">{S.follow}</h3>
      <div class="inv-steps" role="radiogroup" aria-label={S.follow}>
        {(["new", "confirmed", "shipped", "delivered", "returned"] as const).map((s) => (
          <button type="button" role="radio" key={s} class={`st-${s}`} aria-checked={st === s} onClick={() => set(s)}>
            {S.status[s]}
          </button>
        ))}
      </div>
      {msg && waPhone(inv.phone) && (
        <a class="inv-watext" target="_blank" rel="noopener" href={link(t(msg, { name: inv.customer, no: invoiceNo(inv.no), total: cash(x.total), due: cash(x.due), shop: shop.name }))}>
          💬 {t(S.tell, { name: inv.customer || S.shareAny })}
        </a>
      )}
    </section>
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
const DEMO_MESSAGE = "مساء الخير، عايزة شنطة كروس\nوطرحتين شيفون لو سمحت 🌸\nمنة 01000000000";

function demoBook(): Book {
  const now = Date.now();
  const make = (no: number, daysAgo: number, customer: string, lines: [string, number, number][], paid: number): Invoice => ({
    id: `demo${no}`, no, at: now - daysAgo * 864e5, customer, phone: "", shipping: 60, discount: 0, paid, note: "", theme: "royal",
    lines: lines.map(([name, price, qty], i) => ({ id: String(i), name, price, qty })),
  });
  return {
    shop: { name: "متجر نور", phone: "", pay: "noor@instapay", shipping: 60 },
    catalog: [
      { name: "شنطة كروس", price: 420 },
      { name: "طرحة شيفون", price: 150 },
      { name: "محفظة جلد", price: 260 },
    ],
    seq: 26,
    invoices: [make(26, 0, "سارة", [["شنطة كروس", 420, 1]], 480), make(25, 0, "كريم", [["محفظة جلد", 260, 2]], 200), make(24, 2, "ليلى", [["طرحة شيفون", 150, 3]], 510)],
  };
}

async function playDemo() {
  await tap(document.querySelector(".inv-paste"), 2600); // the message lands and the invoice fills itself
  await tap(document.querySelector(".inv-go .btn"), 1600);
  document.querySelector(".inv-paper")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
