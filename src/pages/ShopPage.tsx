// What a seller's customer sees at /s/noor: pick items, write the address, send the order on WhatsApp.
// The shop comes from api/shop.ts; what the customer types goes to the seller's WhatsApp and nowhere else.
import "./shop.css";
import { useEffect, useRef, useState } from "preact/hooks";
import { ar, t } from "../strings/ar";
import { toast, useToast } from "../lib/toast";
import { money } from "../tools/split/calc";
import { PLUS } from "../plus/config";
import { waPhone } from "../tools/invoice/model";
import { fetchShop, orderText, photoUrl, readShop, type Buyer, type PublicShop } from "../tools/invoice/shoplink";

const S = ar.shop;
const cash = (n: number) => money(n, S.sym);

export default function ShopPage({ id }: { id: string }) {
  const [shop, setShop] = useState<PublicShop | null | "failed" | "loading">(() => (id ? "loading" : readShop(location.hash)));
  const [cart, setCart] = useState<Record<number, number>>({});
  const [who, setWho] = useState<Buyer>({ name: "", phone: "", address: "", note: "" });
  const [sent, setSent] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const msg = useToast();

  const open = () => {
    setShop("loading");
    void fetchShop(id).then(setShop);
  };
  useEffect(() => {
    if (id) return open();
    const change = () => {
      setShop(readShop(location.hash));
      setCart({});
      setSent(false);
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, [id]);
  useEffect(() => {
    document.title = shop && typeof shop === "object" ? shop.name : S.metaTitle;
  }, [shop]);

  if (shop === "loading")
    return (
      <main class="shop shop--broken" aria-busy="true">
        <p>{S.loading}</p>
      </main>
    );
  if (shop === "failed")
    return (
      <main class="shop shop--broken">
        <h1>{S.offline}</h1>
        <button type="button" class="shop-send" onClick={open}>
          {S.retry}
        </button>
      </main>
    );
  if (!shop)
    return (
      <main class="shop shop--broken">
        <h1>{S.broken}</h1>
        <p>{S.brokenSub}</p>
      </main>
    );

  const lines = shop.items.map((p, i) => ({ ...p, qty: cart[i] ?? 0 })).filter((l) => l.qty > 0);
  const sub = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const add = (i: number, by: number) => {
    setSent(false);
    setCart((c) => ({ ...c, [i]: Math.min(99, Math.max(0, (c[i] ?? 0) + by)) }));
  };
  const stop = (text: string, field: string) => {
    toast(text);
    form.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();
  };
  const send = (e: Event) => {
    e.preventDefault();
    if (!lines.length) return toast(S.needItem);
    if (!who.name.trim()) return stop(S.needName, "name");
    if (!waPhone(who.phone)) return stop(S.needPhone, "phone");
    if (!who.address.trim()) return stop(S.needAddress, "address");
    const url = `https://wa.me/${shop.phone}?text=${encodeURIComponent(orderText(shop, lines, who))}`;
    setSent(true);
    if (!window.open(url, "_blank")) location.href = url;
  };
  const field = (k: keyof Buyer, label: string, max: number, extra: Record<string, unknown> = {}) => (
    <label>
      <span>{label}</span>
      <input name={k} type="text" maxLength={max} value={who[k]} onInput={(e) => setWho({ ...who, [k]: e.currentTarget.value })} {...extra} />
    </label>
  );

  return (
    <main class="shop">
      <header>
        <h1>
          <bdi>{shop.name}</bdi>
        </h1>
        <p>{S.hello}</p>
      </header>

      <ul class={`shop-items ${shop.items.some((p) => p.photo) ? "has-photos" : ""}`}>
        {shop.items.map((p, i) => {
          const q = cart[i] ?? 0;
          return (
            <li key={i} class={q ? "is-in" : ""}>
              {shop.items.some((x) => x.photo) &&
                (p.photo ? (
                  <img src={photoUrl(id, p.photo)} alt={p.name} width={560} height={560} loading={i < 4 ? "eager" : "lazy"} />
                ) : (
                  <i class="shop-nopic" aria-hidden="true">
                    {p.name.trim().charAt(0)}
                  </i>
                ))}
              <span>
                <b>
                  <bdi>{p.name}</bdi>
                </b>
                <em>{cash(p.price)}</em>
              </span>
              {q ? (
                <div class="shop-qty">
                  <button type="button" aria-label={t(S.less, { name: p.name })} onClick={() => add(i, -1)}>
                    −
                  </button>
                  <b aria-live="polite">{q}</b>
                  <button type="button" aria-label={t(S.more, { name: p.name })} onClick={() => add(i, 1)}>
                    +
                  </button>
                </div>
              ) : (
                <button type="button" class="shop-add" aria-label={`${S.add} ${p.name}`} onClick={() => add(i, 1)}>
                  + {S.add}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {lines.length > 0 && (
        <form ref={form} class="shop-form" onSubmit={send} noValidate>
          <h2>{S.yours}</h2>
          {field("name", S.name, 60, { autocomplete: "name" })}
          {field("phone", S.phone, 20, { type: "tel", inputMode: "tel", dir: "ltr", placeholder: "010…", autocomplete: "tel" })}
          {field("address", S.address, 140, { placeholder: S.addressPh, autocomplete: "street-address" })}
          {field("note", S.note, 100, { placeholder: S.notePh, autocomplete: "off" })}
          <dl>
            {shop.shipping > 0 && (
              <div>
                <dt>{S.shipping}</dt>
                <dd>{cash(shop.shipping)}</dd>
              </div>
            )}
            <div class="shop-total">
              <dt>{S.total}</dt>
              <dd>{cash(sub + shop.shipping)}</dd>
            </div>
          </dl>
          <button class="shop-send" type="submit">
            {S.send}
          </button>
          {sent && (
            <p class="shop-sent" role="status">
              {S.sent}
            </p>
          )}
          <p class="shop-pay">{S.noPay}</p>
        </form>
      )}

      <footer>
        <p>{S.duty}</p>
        <a href="/t/invoice?src=shop">{S.mine} ←</a>
        <a href={`https://wa.me/${PLUS.whatsapp}?text=${encodeURIComponent(t(S.reportText, { shop: shop.name, id }))}`} target="_blank" rel="noopener">
          {S.report}
        </a>
      </footer>

      {lines.length > 0 && !sent && (
        <button type="button" class="shop-bar" onClick={() => form.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
          <span>{S.next}</span>
          <b>{cash(sub + shop.shipping)}</b>
        </button>
      )}
      {msg && (
        <div class="toast" role="status" key={msg}>
          {msg}
        </div>
      )}
    </main>
  );
}
