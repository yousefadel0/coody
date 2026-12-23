import { expect, test, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { arabic, ios } from "../fixtures/whatsapp";
import * as IG from "../fixtures/instagram";

// No tool may send user data anywhere: fail the test on any request that isn't a GET for our own static files.
function guardNetwork(page: Page) {
  const bad: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol === "blob:" || u.protocol === "data:") return;
    if (r.method() !== "GET" || u.host !== "localhost:4173") bad.push(`${r.method()} ${r.url()}`);
  });
  return bad;
}

async function slowCpu(page: Page, project: string) {
  if (project !== "android") return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 }); // low/mid-range Android
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("coody.intro.v1", "1")); // skip the intro
});

test("home lists the newest tools first, with the new stamp", async ({ page }) => {
  await page.goto("/");
  const titles = page.locator(".tile .tile-title");
  await expect(titles.nth(0)).toHaveText("جروبك رابد");
  await expect(titles.nth(1)).toHaveText("نظّم الجمعية");
  await expect(titles.nth(2)).toHaveText("مين مش عاملك فولو باك؟");
  await expect(titles.nth(3)).toHaveText("أشباح جروب الواتساب");
  await expect(page.locator(".tile").nth(0).locator(".tile-stamp")).toHaveText("جديد");
});

for (const path of ["/t/followback", "/t/whatsapp", "/t/split"]) {
  test(`deep link ${path} opens the tool with its own link preview`, async ({ page, request }) => {
    // vite preview always answers with the SPA page; Vercel serves this static file for the same URL
    const html = await (await request.get(`${path}/index.html`)).text();
    expect(html).toContain(`og/${path.split("/").pop()}.jpg`);
    await page.goto(path);
    await expect(page.locator(".toolbar-title")).toBeVisible();
  });
}

test("WhatsApp ghosts: Arabic export -> awards, ghosts, story card, nothing sent", async ({ page }, info) => {
  const bad = guardNetwork(page);
  await slowCpu(page, info.project.name);
  await page.goto("/t/whatsapp");
  await expect(page.getByText("مفيش حاجة بتترفع، كله على موبايلك")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "WhatsApp Chat.txt", mimeType: "text/plain", buffer: Buffer.from(arabic) });
  await expect(page.locator(".result-title")).toContainText("الجروب اتكشف", { timeout: 15_000 });
  await expect(page.locator(".award--talker")).toContainText("الرغّاي");
  await expect(page.locator(".ghosts-card")).toContainText("•••• 5678"); // phone masked by default
  await expect(page.locator(".story-preview img")).toBeVisible({ timeout: 15_000 });
  expect(bad).toEqual([]);
});

test("WhatsApp: iPhone zip with _chat.txt", async ({ page }) => {
  await page.goto("/t/whatsapp");
  const zip = Buffer.from(zipSync({ "_chat.txt": strToU8(ios) }));
  await page.locator('input[type="file"]').setInputFiles({ name: "WhatsApp Chat - Shella.zip", mimeType: "application/zip", buffer: zip });
  await expect(page.locator(".result-stats")).toContainText("4 رسالة");
});

test("Follow back: Instagram ZIP -> three tabs, CSV, no password asked", async ({ page }, info) => {
  const bad = guardNetwork(page);
  await slowCpu(page, info.project.name);
  await page.goto("/t/followback");
  await expect(page.locator(".no-password")).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  const zip = Buffer.from(
    zipSync({
      "connections/followers_and_following/followers_1.json": strToU8(IG.followersOld),
      "connections/followers_and_following/following.json": strToU8(IG.followingNew),
    }),
  );
  await page.locator('input[type="file"]').setInputFiles({ name: "instagram-me.zip", mimeType: "application/zip", buffer: zip });
  const tabs = page.locator(".fb-tab .fb-num");
  await expect(tabs.nth(0)).toHaveText("2", { timeout: 15_000 }); // celebrity + only.href (new-format username from href) don't follow back
  await expect(page.locator(".fb-list")).toContainText("@");
  const dl = page.waitForEvent("download");
  await page.getByText("نزّل القايمة CSV").click();
  expect((await dl).suggestedFilename()).toMatch(/\.csv$/);
  expect(bad).toEqual([]);
});

test("Follow back: a broken file shows a friendly error", async ({ page }) => {
  await page.goto("/t/followback");
  await page.locator('input[type="file"]').setInputFiles({ name: "following.json", mimeType: "application/json", buffer: Buffer.from('{"relationships_following": [') });
  await expect(page.locator(".oops")).toContainText("بايظ");
});

test("Split: people, items, service, payer -> fair totals and transfers", async ({ page }) => {
  const bad = guardNetwork(page);
  await page.goto("/t/split");
  const name = page.getByPlaceholder("اكتب اسم ودوس إضافة");
  for (const n of ["أحمد", "سارة", "كريم"]) {
    await name.fill(n);
    await name.press("Enter");
  }
  const addItem = page.getByRole("button", { name: "+ زوّد حاجة" });
  // أحمد: 300 alone, سارة + كريم share 120
  await addItem.click();
  let item = page.locator(".item").last();
  await item.locator(".price input").fill("300");
  await item.getByRole("button", { name: "أحمد" }).click();
  await addItem.click();
  item = page.locator(".item").last();
  await item.locator(".price input").fill("١٢٠"); // Arabic digits work too
  await item.getByRole("button", { name: "سارة" }).click();
  await item.getByRole("button", { name: "كريم" }).click();
  await page.locator("summary", { hasText: "الإضافات" }).click();
  await page.getByRole("button", { name: "10%" }).click();
  await page.locator(".split-result .share-chip", { hasText: "أحمد" }).click(); // Ahmed paid
  const totals = page.locator(".total-card .tc-total");
  await expect(totals.nth(0)).toHaveText("330 ج.م");
  await expect(totals.nth(1)).toHaveText("66 ج.م");
  await expect(page.locator(".bill-line")).toContainText("462");
  await expect(page.locator(".transfers li")).toHaveCount(2);
  await expect(page.locator(".equal-gain")).toContainText("176"); // 330 - 154
  expect(bad).toEqual([]);
});

test("inside Instagram's browser: banner with 'open in Chrome'", async ({ browser }) => {
  const ctx = await browser.newContext({ ...{ viewport: { width: 393, height: 851 } }, userAgent: "Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Instagram 312.0.0.32.112 Android" });
  const page = await ctx.newPage();
  await page.goto("/t/whatsapp");
  await expect(page.locator(".inapp")).toContainText("إنستجرام");
  await expect(page.getByRole("button", { name: "افتح في كروم" })).toBeVisible();
  await ctx.close();
});
