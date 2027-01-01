import { readFileSync } from "node:fs";
import { join as path } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { join, openHome } from "./helpers";

// Headless Chromium renders the globe with software WebGL, so allow extra time.
test.setTimeout(90_000);

interface Dua {
  id: string;
  title: string;
}
const DUAS = JSON.parse(readFileSync(path(__dirname, "../public/data/duas.json"), "utf8")) as Dua[];

const PHONE = { width: 390, height: 844 };
const reader = (page: Page) => page.locator("dialog.reader");
const current = (page: Page) => reader(page).locator(".page:not([inert])");
const place = (page: Page) => reader(page).locator(".reader-name span");

async function openDuas(page: Page, hash = "#duas"): Promise<void> {
  await page.goto(`/${hash}`);
  await expect(page.getByRole("main", { name: "Duas" }).getByRole("heading").first()).toBeVisible();
  await expect(page.getByText("Opening the duas…")).toBeHidden();
}

/** What sticks out of the page sideways, apart from the rows that scroll. */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector("dialog[open]") ?? document.querySelector(".duas .scroller")!;
    return [...root.querySelectorAll("button, h2, h3, p, strong, small, b, a, input")]
      .filter((e) => !e.closest(".popular, .arches, .sr-only, .page[inert]"))
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.left < -1 || r.right > window.innerWidth + 1);
      })
      .map((e) => `${e.tagName} ${e.textContent?.slice(0, 40)}`);
  });

test("opens from the navigation and goes back to the live page", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openHome(page);
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Duas" }).click();
  await expect(page).toHaveURL(/#duas$/);
  await expect(page.getByRole("heading", { name: "What would you like to ask for?" })).toBeVisible();
  await page.getByRole("button", { name: "Anxious" }).click();
  await expect(page.getByRole("heading", { name: "When you feel anxious" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "What is in your heart?" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Join the recitation" })).toBeVisible();
});

test("searches in English and Arabic, and says when nothing matches", async ({ page }) => {
  await openDuas(page);
  const search = page.getByRole("searchbox", { name: "Search the duas" });
  const rows = page.locator(".list li");
  await search.fill("istikara");
  await expect(rows.first()).toContainText("Istikhara");
  await search.fill("رب اشرح لي");
  await expect(rows.first()).toContainText("Open my heart");
  await search.fill("zzzz");
  await expect(page.getByText("No dua matches “zzzz”")).toBeVisible();
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expect(page.getByRole("heading", { name: "What is in your heart?" })).toBeVisible();
});

test("reads a list one by one, counting each dua and moving on", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openDuas(page, "#duas/after-prayer");
  await page.getByRole("button", { name: "Begin" }).click();
  await expect(place(page)).toHaveText("1 of 12");
  const bead = reader(page).locator(".bead");
  const times = Number(/of (\d+)/.exec((await bead.getAttribute("aria-label")) ?? "")?.[1] ?? 1);
  for (let i = 0; i < times; i++) await bead.click();
  await expect(place(page)).toHaveText("2 of 12");
  await page.keyboard.press("ArrowLeft");
  await expect(place(page)).toHaveText("1 of 12");
  await reader(page).locator(".track").evaluate((t) => t.scrollTo({ left: t.clientWidth, behavior: "instant" }));
  await expect(place(page)).toHaveText("2 of 12");
  for (let i = 0; i < 11; i++) await page.keyboard.press("ArrowRight");
  await expect(place(page)).toHaveText("Complete");
  await current(page).getByRole("button", { name: "Done" }).click();
  await expect(reader(page)).toBeHidden();
  await expect(page).toHaveURL(/#duas\/after-prayer$/);
});

test("the back button closes the dua, and a link opens one", async ({ page }) => {
  await openDuas(page, "#duas/umrah");
  await page.locator(".list li button").nth(2).click();
  await expect(place(page)).toHaveText("3 of 7");
  await page.goBack();
  await expect(reader(page)).toBeHidden();
  await expect(page.getByRole("heading", { name: "Umrah" })).toBeVisible();
  await openDuas(page, "#dua/kursi");
  await page.reload();
  await expect(current(page).getByRole("heading", { name: "Ayat al-Kursi" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/#duas$/);
});

test("a dua is saved on the device", async ({ page }) => {
  await openDuas(page, "#dua/kursi");
  await current(page).getByRole("button", { name: "Save" }).click();
  await reader(page).getByRole("button", { name: "Text options" }).click();
  await reader(page).getByRole("switch", { name: "Transliteration" }).click();
  await expect(current(page).locator(".transliteration")).toHaveCount(0);
  await page.goto("/#duas/saved");
  await page.reload();
  await expect(page.locator(".list li")).toHaveCount(1);
  await expect(page.locator(".list li")).toContainText("Ayat al-Kursi");
});

test("a Quran dua is recited with each word lit, and ends the live recitation", async ({ page }) => {
  await openHome(page);
  await join(page, 15_000);
  await page.evaluate(() => (window.location.hash = "#dua/ikhlas"));
  await current(page).getByRole("button", { name: "Listen" }).click();
  const lit = current(page).locator('.word[data-state="lit"]');
  await expect(lit).toHaveText(/قُلْ/, { timeout: 10_000 });
  await expect(lit).not.toHaveText(/قُلْ/, { timeout: 10_000 });
  await expect(current(page).locator('.word[data-state="said"]').first()).toHaveText(/قُلْ/);
  expect(await page.evaluate(() => window.__tilawah!.store.getState().status)).toBe("idle");
  await current(page).getByRole("button", { name: "Stop" }).click();
  await expect(current(page).getByRole("button", { name: "Listen" })).toBeVisible();
  await expect(lit).toHaveCount(0);
});

const SIZES = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 844, height: 390 },
  { width: 1366, height: 768 },
];
SIZES.forEach((viewport, n) => {
  test(`every page fits a ${viewport.width} by ${viewport.height} screen`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openDuas(page);
    for (const moment of await page.locator(".moment").all()) {
      await moment.click();
      expect(await overflow(page)).toEqual([]);
    }
    for (const set of ["feeling-anxious", "about-protect", "prophet-musa", "the-prayer", "saved"]) {
      await page.evaluate((s) => (window.location.hash = `#duas/${s}`), set);
      await expect(page.locator(".list")).toBeVisible();
      expect(await overflow(page), set).toEqual([]);
    }
    // Between them, the sizes go through every dua.
    for (const dua of DUAS.filter((_, i) => i % SIZES.length === n)) {
      await page.evaluate((id) => (window.location.hash = `#dua/${id}`), dua.id);
      await expect(current(page).getByRole("heading", { level: 3 })).toHaveText(dua.title);
      expect(await overflow(page), dua.id).toEqual([]);
      expect(await current(page).evaluate((e) => e.scrollWidth - e.clientWidth), dua.id).toBeLessThanOrEqual(1);
    }
  });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`has no serious accessibility violations (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const hash of ["#duas", "#duas/morning", "#dua/open-my-heart"]) {
      await openDuas(page, hash).catch(() => undefined); // the page is inert behind a dua
      if (hash.startsWith("#dua/")) await expect(reader(page)).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => ({ id: v.id, nodes: v.nodes.map((x) => x.target.join(" ")) })), hash).toEqual([]);
    }
  });
}
