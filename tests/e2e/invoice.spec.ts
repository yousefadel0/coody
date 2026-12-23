import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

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
  await page.getByRole("button", { name: "نزّل الصورة" }).click();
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
