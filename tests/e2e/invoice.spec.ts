import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { BrowserContext } from "@playwright/test";
import { DELETE, GET, PUT } from "../../api/shop";
import { fakeRedis } from "../fake-redis";

/** The real api/shop.ts on a pretend database (vite preview has no functions). */
async function withShopApi(...ctxs: BrowserContext[]) {
  for (const c of ctxs)
    await c.route("**/api/shop*", async (route) => {
      const r = route.request();
      const run = { GET, PUT, DELETE }[r.method() as "GET"];
      const res = await run(new Request(r.url(), { method: r.method(), body: r.postData() ?? undefined }));
      await route.fulfill({ status: res.status, contentType: res.headers.get("content-type") ?? "", body: Buffer.from(await res.arrayBuffer()) });
    });
}

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15_000);
  await page.addInitScript(() => localStorage.setItem("coody.onboard.v1", "1")); // the welcome tour covers the home page
  await page.addInitScript(() => localStorage.setItem("coody.intro.v1", "1"));
});

test("invoice: fill, image, reminder, paid, still there after a reload, nothing sent", async ({ page }, info) => {
  const bad: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol === "blob:" || u.protocol === "data:") return;
    if (r.method() !== "GET" || u.host !== "localhost:4173") bad.push(`${r.method()} ${r.url()}`);
  });
  await page.goto("/t/invoice");
  await page.getByRole("button", { name: "فاتورة جديدة" }).click();
  // an empty form explains itself instead of making an empty invoice
  await page.getByRole("button", { name: "اعمل الفاتورة" }).click();
  await expect(page.locator(".toast")).toContainText("اسم محلك");
  await page.locator(".inv-shop input").fill("متجر نور");
  await page.locator(".inv-customer").fill("منة");
  await page.locator('input[type="tel"]').fill("٠١٠١٢٣٤٥٦٧٨");
  await page.locator(".inv-name").fill("طرحة شيفون");
  await page.locator(".inv-price input").fill("١٥٠");
  await page.getByRole("button", { name: "أكتر" }).click();
  await page.locator(".inv-extras summary").click();
  await page.getByLabel("الشحن").fill("60");
  await page.getByLabel("دفع كام؟").fill("100");
  await expect(page.locator(".inv-go b")).toContainText("360");
  await page.getByRole("button", { name: "اعمل الفاتورة" }).click();

  const img = page.locator(".inv-paper img");
  await expect(img).toBeVisible();
  expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1080);
  const href = await page.getByRole("link", { name: /بلطف/ }).getAttribute("href");
  expect(href).toContain("wa.me/201012345678");
  expect(decodeURIComponent(href!)).toContain("260");
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "نزّلها" }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe("Invoice_0001.png");
  await file.saveAs(info.outputPath("invoice.png"));

  await page.reload();
  await expect(page.locator(".inv-list li")).toHaveCount(1);
  await expect(page.locator(".inv-dash-side b")).toContainText("260");
  await page.locator(".inv-list button").click();
  await page.getByRole("button", { name: /الفلوس وصلت/ }).click();
  await expect(page.locator(".inv-owes")).toHaveCount(0);
  expect(bad).toEqual([]);
});

test("invoice: a backup brings the notebook back on a clean phone", async ({ page, browser }, info) => {
  await page.goto("/t/invoice");
  await page.evaluate(() =>
    localStorage.setItem("coody.invoices.v1", JSON.stringify({ shop: { name: "نور", phone: "", pay: "" }, seq: 3, invoices: [{ id: "z", no: 3, at: Date.now(), customer: "كريم", phone: "", lines: [{ id: "1", name: "شنطة", price: 420, qty: 1 }], shipping: 0, discount: 0, paid: 0, note: "", theme: "classic" }] })),
  );
  await page.reload();
  await page.locator(".inv-backup summary").click();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "نزّل نسخة" }).click();
  const path = info.outputPath("backup.json");
  await (await dl).saveAs(path);
  expect(JSON.parse(readFileSync(path, "utf8")).invoices).toHaveLength(1);

  const ctx = await browser.newContext();
  const clean = await ctx.newPage();
  await clean.goto("http://localhost:4173/t/invoice");
  await clean.locator('.inv-backup input[type="file"]').setInputFiles(path);
  await expect(clean.locator(".inv-list li")).toHaveCount(1);
  await ctx.close();
});

test("invoice: 15 free a month, then the Plus sheet with both prices; old invoices still open", async ({ page }) => {
  await page.addInitScript(() => {
    const d = new Date();
    localStorage.setItem("coody.month.v1", JSON.stringify({ invoice: { m: `${d.getFullYear()}-${d.getMonth() + 1}`, n: 15 } }));
  });
  await page.goto("/t/invoice");
  await page.getByRole("button", { name: "فاتورة جديدة" }).click();
  const sheet = page.locator(".plus-card");
  await expect(sheet).toContainText("15 فاتورة");
  await expect(sheet.locator(".plus-step").first()).toContainText("99");
  await sheet.getByRole("radio", { name: /39/ }).click();
  await expect(sheet.locator(".plus-step").first()).toContainText("39");
  expect(decodeURIComponent((await sheet.locator('a[href*="wa.me"]').getAttribute("href"))!)).toContain("شهر – 39 جنيه");
});

test("invoice: the demo plays to a finished invoice and saves nothing", async ({ page }) => {
  await page.goto("/t/invoice?demo=1");
  // the form (with its quick-add row) must fit the phone, nothing cut off at the side
  await page.getByRole("button", { name: "فاتورة جديدة" }).click();
  const width = page.viewportSize()!.width;
  for (const sel of [".inv-customer", ".inv-line", ".inv-go"]) {
    const b = (await page.locator(sel).boundingBox())!;
    expect(b.x, sel).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width, sel).toBeLessThanOrEqual(width);
  }
  await page.reload();
  await page.getByRole("button", { name: /شغّل العرض/ }).click();
  await expect(page.locator(".inv-paper img")).toBeVisible({ timeout: 25_000 });
  expect(await page.evaluate(() => localStorage.getItem("coody.invoices.v1"))).toBeNull();
});

test("home: the invoice card leads to the tool", async ({ page }) => {
  await page.goto("/");
  await page.locator(".feature").click();
  await expect(page).toHaveURL(/\/t\/invoice$/);
});

test("invoice: price list once, then a pasted message fills the invoice; the old customer comes back", async ({ page }) => {
  // no clipboard permission (like Instagram's browser): the paste box opens instead
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { readText: () => Promise.reject(new Error("no")) } }));
  await page.goto("/t/invoice");
  await page.locator(".inv-catalog summary").click();
  await page.locator(".inv-catalog textarea").fill("شنطة كروس 420\nشنطة ضهر 550\nطرحة شيفون ١٥٠");
  await page.getByLabel("الشحن المعتاد").fill("60");
  await page.getByRole("button", { name: /احفظ القايمة/ }).click();

  await page.locator(".inv-paste").click();
  await page.locator(".inv-box textarea").fill("مساء الخير عايزة شنطة وطرحتين\nمنة 01012345678");
  await page.getByRole("button", { name: "املى الفاتورة" }).click();
  await expect(page.locator(".inv-customer")).toHaveValue("منة");
  await expect(page.locator('input[type="tel"]').first()).toHaveValue("01012345678");
  await expect(page.locator(".inv-go b")).toContainText("360"); // two scarves + delivery
  await page.locator(".inv-ask button", { hasText: "ضهر" }).click(); // two kinds of bag: it asks
  await expect(page.locator(".inv-go b")).toContainText("910");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await page.locator(".inv-shop input").fill("متجر نور");
  await page.getByRole("button", { name: "اعمل الفاتورة" }).click();
  await expect(page.locator(".inv-paper img")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "فاتورة جديدة" }).click();
  await page.locator(".inv-customer").fill("من");
  await page.locator(".inv-known button").click();
  await expect(page.locator('input[type="tel"]').first()).toHaveValue("01012345678");
  await page.getByRole("button", { name: /نفس طلبه/ }).click();
  await expect(page.locator(".inv-go b")).toContainText("910");
});

test("invoice: one tap pastes straight from the clipboard", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { readText: () => Promise.resolve("كريم 01112345678") } }));
  await page.goto("/t/invoice");
  await page.locator(".inv-paste").click();
  await expect(page.locator(".inv-customer")).toHaveValue("كريم");
  await expect(page.locator(".inv-found")).toContainText("ملقيناش صنف"); // honest about what it didn't find
});

const SAVED = JSON.stringify({ shop: { name: "نور", phone: "", pay: "" }, seq: 3, invoices: [{ id: "z", no: 3, at: 1, customer: "كريم", phone: "01012345678", lines: [{ id: "1", name: "شنطة", price: 400, qty: 1 }], shipping: 60, discount: 0, paid: 0, note: "", theme: "classic" }] });

test("invoice: discount by % or by pounds", async ({ page }) => {
  await page.addInitScript((b) => localStorage.setItem("coody.invoices.v1", b), SAVED);
  await page.goto("/t/invoice");
  await page.locator(".inv-list button").click();
  await page.getByRole("button", { name: "عدّل" }).click();
  const off = page.getByLabel("خصم", { exact: true });
  await off.fill("5%"); // typing the sign is enough
  await expect(page.locator(".inv-go b")).toContainText("440");
  await expect(page.locator(".inv-off")).toContainText("يعني 20");
  await page.getByRole("radio", { name: "ج.م" }).click();
  await off.fill("50");
  await expect(page.locator(".inv-go b")).toContainText("410");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("invoice: phone sends the picture by the share sheet; prints the invoice alone", async ({ page }) => {
  await page.addInitScript((b) => {
    localStorage.setItem("coody.invoices.v1", b);
    const w = window as unknown as { shared: string[]; printed: number };
    w.shared = [];
    w.printed = 0;
    navigator.canShare = () => true;
    navigator.share = async (d) => void w.shared.push(d!.files![0].type);
    window.print = () => void w.printed++;
  }, SAVED);
  await page.goto("/t/invoice");
  await page.locator(".inv-list button").click();
  await page.getByRole("button", { name: /ابعتها واتساب/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: string[] }).shared)).toEqual(["image/png"]);
  await expect(page.locator(".inv-watext")).toHaveAttribute("href", /wa\.me\/201012345678/);
  await page.getByRole("button", { name: /اطبعها/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-sheet")).toBeVisible();
  await expect(page.locator(".inv-ready")).toBeHidden();
});

test("invoice: on a computer it copies the picture and opens the customer's chat", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  const page = await ctx.newPage();
  await page.addInitScript((b) => {
    localStorage.setItem("coody.intro.v1", "1");
    localStorage.setItem("coody.invoices.v1", b);
    const w = window as unknown as { log: string[] };
    w.log = [];
    Object.defineProperty(navigator, "clipboard", { value: { write: async (i: ClipboardItem[]) => void w.log.push(i[0].types[0]) } });
    window.open = (u) => (w.log.push(String(u)), null);
  }, SAVED);
  await page.goto("http://localhost:4173/t/invoice");
  await page.locator(".inv-list button").click();
  await page.getByRole("button", { name: /ابعتها واتساب/ }).click();
  await expect(page.locator(".inv-sent")).toContainText("Ctrl + V");
  expect(await page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual(["image/png", "https://wa.me/201012345678"]);
  await ctx.close();
});

test("mini shop: seller's link -> customer orders -> pasted order becomes a followed invoice", async ({ page, browser }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("coody.invoices.v1")) localStorage.setItem("coody.invoices.v1", JSON.stringify({ shop: { name: "", phone: "", pay: "", shipping: 60 }, seq: 0, invoices: [], catalog: [{ name: "شنطة كروس", price: 420 }, { name: "طرحة شيفون", price: 150 }] }));
    Object.defineProperty(navigator, "clipboard", { value: { readText: () => Promise.resolve((window as unknown as { clip?: string }).clip ?? "") } });
  });
  const kv = fakeRedis();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, serviceWorkers: "block" });
  await withShopApi(page.context(), ctx);
  await page.goto("/t/invoice");
  await page.locator(".inv-mini summary").click();
  await page.locator(".inv-mini input").first().fill("متجر نور");
  await page.locator('.inv-mini input[type="tel"]').fill("01012345678");
  await page.getByLabel(/اسم اللينك/).fill("Noor متجر Store");
  await page.getByRole("button", { name: "اعمل لينك محلي" }).click();
  await expect(page.locator(".inv-url")).toHaveText("localhost:4173/s/noor-store");
  const url = (await page.getByRole("link", { name: "شوفه زي الزبون" }).getAttribute("href"))!;

  // the customer, on another phone
  const c = await ctx.newPage();
  c.setDefaultTimeout(15_000);
  const sentOut: string[] = [];
  c.on("request", (r) => (r.method() !== "GET" || !/^(http:\/\/localhost:4173|data:|blob:)/.test(r.url())) && sentOut.push(r.url()));
  await c.addInitScript(() => (window.open = (u) => (((window as unknown as { wa: string }).wa = String(u)), window)));
  await c.goto(url);
  await expect(c.locator("h1")).toHaveText("متجر نور");
  await c.getByRole("button", { name: "ضيف شنطة كروس" }).click();
  await c.getByRole("button", { name: "ضيف طرحة شيفون" }).click();
  await c.getByRole("button", { name: "زوّد طرحة شيفون" }).click();
  await expect(c.locator(".shop-bar")).toContainText("780");
  await c.locator(".shop-bar").click();
  await c.locator(".shop-send").click();
  await expect(c.locator(".toast")).toContainText("اسمك"); // says what's missing
  await c.getByLabel("اسمك").fill("منة");
  await c.getByLabel("موبايلك").fill("01112345678");
  await c.getByLabel("العنوان بالتفصيل").fill("المعادي، شارع 9");
  await c.locator(".shop-send").click();
  await expect(c.locator(".shop-sent")).toBeVisible();
  const wa = new URL(await c.evaluate(() => (window as unknown as { wa: string }).wa));
  expect(wa.pathname).toBe("/201012345678");
  expect(await c.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(sentOut).toEqual([]);

  // a product photo: picked on the seller's phone, squared, and shown to the customer
  const big = await page.evaluate(() => {
    const cv = Object.assign(document.createElement("canvas"), { width: 1600, height: 900 });
    const g = cv.getContext("2d")!;
    for (let i = 0; i < 4000; i++) (g.fillStyle = `hsl(${(i * 37) % 360} 70% 50%)`), g.fillRect((i * 97) % 1600, (i * 61) % 900, 40, 40);
    return cv.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("صورة شنطة كروس").setInputFiles({ name: "bag.png", mimeType: "image/png", buffer: Buffer.from(big, "base64") });
  await expect(page.locator(".inv-photos img")).toHaveCount(1);
  await expect.poll(() => kv.db.get("preview:shop:noor-store") ?? "").toContain('"photo"');
  await page.getByLabel("صورة طرحة شيفون").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await expect(page.locator(".toast")).toContainText("ما اتفتحتش");

  // a new price reaches the same link by itself, and the photo stays
  await page.locator(".inv-catalog summary").click();
  await page.locator(".inv-catalog textarea").fill("شنطة كروس 420\nطرحة شيفون 150\nمحفظة 260");
  await page.getByRole("button", { name: /احفظ القايمة/ }).click();
  await expect.poll(() => kv.db.get("preview:shop:noor-store") ?? "").toContain("محفظة");
  await c.reload();
  await expect(c.locator(".shop-items li")).toHaveCount(3);
  await expect.poll(() => c.locator(".shop-items img").evaluateAll((all) => all.map((i) => [(i as HTMLImageElement).naturalWidth, (i as HTMLImageElement).naturalWidth === (i as HTMLImageElement).naturalHeight]))).toEqual([[expect.any(Number), true]]);
  expect(await c.locator(".shop-items img").evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(300);
  await ctx.close();

  // the seller pastes it
  await page.evaluate((m) => ((window as unknown as { clip: string }).clip = m), wa.searchParams.get("text")!);
  await page.locator(".inv-paste").click();
  await expect(page.locator(".inv-customer")).toHaveValue("منة");
  await expect(page.locator(".inv-go b")).toContainText("780");
  await expect(page.locator(".inv-found .inv-bad")).toHaveCount(0);
  await page.getByRole("button", { name: "اعمل الفاتورة" }).click();
  await expect(page.locator(".inv-paper img")).toBeVisible();
  await expect(page.getByRole("radio", { name: "جديد" })).toBeChecked();
  await page.getByRole("radio", { name: "اتشحن" }).click();
  expect(decodeURIComponent((await page.locator(".inv-follow a").getAttribute("href"))!)).toContain("خرج للشحن");
  await page.reload();
  await page.getByRole("radio", { name: /شغّالة/ }).click();
  await expect(page.locator(".inv-list li")).toContainText("اتشحن");

  // closing the shop really removes it
  page.once("dialog", (d) => d.accept());
  await page.locator(".inv-mini summary").click();
  await page.getByRole("button", { name: /اقفل المحل/ }).click();
  await expect(page.locator(".inv-url")).toHaveCount(0);
  expect(kv.db.has("preview:shop:noor-store")).toBe(false);
  kv.restore();
});

test("mini shop: a broken link says so", async ({ page }) => {
  await page.goto("/s#nonsense");
  await expect(page.locator("h1")).toContainText("مش موجود");
});
