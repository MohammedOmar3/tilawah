import { readFileSync } from "node:fs";
import { join as path } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { join, openHome } from "./helpers";

// Headless Chromium renders the globe with software WebGL, so allow extra time.
test.setTimeout(90_000);

// The mushaf's own fonts are not in this repository, so the tests draw every word as a box.
const BOXES = readFileSync(path(__dirname, "fixtures/boxes.woff2"));
const FONT_HOST = "verses.quran.foundation";

test.beforeEach(async ({ page }) => {
  await page.route(`https://${FONT_HOST}/**`, (route) =>
    route.fulfill({
      contentType: "font/woff2",
      headers: { "access-control-allow-origin": "*" },
      body: BOXES,
    }),
  );
});

const word = (page: Page, ayah: string, n: number) => page.locator(`.w[data-k="${ayah}"][data-n="${n}"]`);
const panel = (page: Page) => page.getByRole("group", { name: "Recitation and page controls" });

async function openMushaf(page: Page, at: number): Promise<void> {
  await page.goto(`/#page-${at}`);
  await expect(page.locator(`.leaf[data-p="${at}"]`)).toBeVisible();
  await expect(panel(page)).toBeVisible();
}

/** Plays recordings this many times faster. */
const hurry = (page: Page, rate: number) =>
  page.addInitScript((r) => {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      this.defaultPlaybackRate = r;
      this.playbackRate = r;
      return play.call(this);
    };
  }, rate);

test("opens from the navigation, turns pages, and goes back to the live page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openHome(page);
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Quran" }).click();
  await expect(page.locator(".leaf")).toHaveCount(2);
  await expect(page).toHaveURL(/#page-1$/);
  await expect(page.getByTestId("counts")).toBeHidden();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL(/#page-3$/);
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/#page-1$/);
  await expect(page.getByRole("button", { name: "Previous page" })).toBeDisabled();
  await page.goBack();
  await expect(page.getByRole("button", { name: "Join the recitation" })).toBeVisible();
});

test("the index finds surahs, ayat, juz and pages", async ({ page }) => {
  await openMushaf(page, 1);
  const open = page.getByRole("button", { name: /Open the index/ });
  const search = page.getByRole("searchbox");
  for (const [query, row, at] of [
    ["mulk", /Al-Mulk/, 562],
    ["2:255", /ayah 255/, 42],
    ["juz 30", /Juz 30/, 582],
    ["page 100", /Page 100/, 100],
  ] as const) {
    await open.click();
    await search.fill(query);
    await page.getByRole("dialog", { name: "Index" }).getByRole("button", { name: row }).first().click();
    await expect(page).toHaveURL(new RegExp(`#page-${at}$`));
    await expect(page.locator(`.leaf[data-p="${at}"]`)).toBeVisible();
  }
  await open.click();
  await search.fill("nothing like this");
  await expect(page.getByText("Nothing matches")).toBeVisible();
  await page.keyboard.press("Escape");
});

test("a tap recites from there, with a light on the word and a line filling under it", async ({ page }) => {
  await openMushaf(page, 604);
  await word(page, "112:2", 1).click();
  await expect(panel(page).getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(word(page, "112:2", 1)).toHaveClass(/\bnow\b/);
  await expect(word(page, "112:2", 2)).toHaveClass(/\bnow\b/, { timeout: 10_000 });

  const samples = await page.evaluate(
    () =>
      new Promise<{ covers: boolean; line: number }[]>((resolve) => {
        const out: { covers: boolean; line: number }[] = [];
        const take = () => {
          const light = [...document.querySelectorAll<HTMLElement>(".gl")].find((g) => Number(g.style.opacity) > 0.9);
          const now = document.querySelector(".w.now")?.getBoundingClientRect();
          if (light && now) {
            const l = light.getBoundingClientRect();
            const line = light.firstElementChild!.getBoundingClientRect();
            out.push({ covers: l.left <= now.left + 6 && l.right >= now.right - 6, line: line.width / l.width });
          }
          if (out.length < 30) requestAnimationFrame(take);
          else resolve(out);
        };
        take();
      }),
  );
  expect(samples.every((s) => s.covers)).toBe(true);
  expect(samples.at(-1)!.line).toBeGreaterThan(samples[0]!.line);

  await panel(page).getByRole("button", { name: "Pause" }).click();
  await expect(panel(page).getByRole("button", { name: "Play" })).toBeVisible();
  await panel(page).getByRole("button", { name: "Next ayah" }).click();
  await expect(word(page, "112:3", 1)).toHaveClass(/\bnow\b/);
});

test("playing here leaves the live recitation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openHome(page);
  await join(page, 15_000);
  await page.getByRole("button", { name: "Quran" }).click();
  await expect(panel(page)).toBeVisible();
  // Looking alone does not stop it.
  expect(await page.evaluate(() => window.__tilawah!.store.getState().status)).toBe("playing");
  await panel(page).getByRole("button", { name: "Play" }).click();
  await expect(page.getByText("You left the live recitation")).toBeVisible();
  expect(await page.evaluate(() => window.__tilawah!.store.getState().status)).toBe("idle");
  await page.getByRole("button", { name: "Live" }).click();
  await expect(page.getByRole("button", { name: "Join the recitation" })).toBeVisible();
});

test("memorizing goes from listening to reciting from memory", async ({ page }) => {
  await hurry(page, 4);
  await page.setViewportSize({ width: 390, height: 844 });
  await openMushaf(page, 604);
  const controls = panel(page);
  await controls.getByRole("button", { name: "Memorize" }).click();
  await word(page, "112:1", 1).click(); // inside the passage: starts again from this ayah
  await expect(controls).toContainText("Al-Ikhlaas 1");
  await controls.getByRole("button", { name: "3×" }).click();
  await controls.getByRole("button", { name: "Begin" }).click();
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeHidden();
  await expect(controls.locator('[aria-current="step"]')).toHaveText("Listen");
  await expect(controls.locator('[aria-current="step"]')).toHaveText("Recite along", { timeout: 30_000 });
  await expect(word(page, "112:1", 1)).toHaveClass(/\bin\b/);
  await expect(page.locator(".w.in.gone").first()).toBeAttached({ timeout: 15_000 });

  // From memory: the words are gone until they are asked for or recited.
  await expect(controls.getByRole("button", { name: "Check me" })).toBeVisible({ timeout: 30_000 });
  await expect(word(page, "112:1", 2).locator("i")).toHaveCSS("opacity", "0");
  await word(page, "112:1", 2).click();
  await expect(word(page, "112:1", 2).locator("i")).toHaveCSS("opacity", "1");
  await controls.getByRole("button", { name: "Check me" }).click();
  await controls.getByRole("button", { name: "Once more" }).click({ timeout: 30_000 });
  await expect(word(page, "112:1", 2)).toHaveClass(/\bwatch\b/);
  await controls.getByRole("button", { name: "Check me" }).click();
  await controls.getByRole("button", { name: "I had it" }).click({ timeout: 30_000 });
  await expect(controls).toContainText("Marked on your page");
  await controls.getByRole("button", { name: "Done" }).click();
  await expect(word(page, "112:1", 0)).toHaveClass(/\blearned\b/);
  await expect(word(page, "112:1", 2)).not.toHaveClass(/\bwatch\b/);

  await page.reload();
  await expect(word(page, "112:1", 0)).toHaveClass(/\blearned\b/);
});

for (const [width, height] of [
  [320, 568],
  [360, 640],
  [390, 664],
  [430, 740],
] as const) {
  test(`the page keeps still while memorizing at ${width} by ${height}`, async ({ page }) => {
    await hurry(page, 4);
    await page.setViewportSize({ width, height });
    await openMushaf(page, 604);
    const controls = panel(page);
    await controls.getByRole("button", { name: "Memorize" }).click();
    await word(page, "112:1", 1).click();
    await word(page, "112:2", 1).click();
    await controls.getByRole("button", { name: "1×", exact: true }).click();
    await page.evaluate(() => {
      const seen = ((window as unknown as { seen: string[] }).seen = []) as string[];
      const look = () => {
        const at = [".leaf", ".panel"].map((s) => {
          const { x, y, width, height } = document.querySelector(s)!.getBoundingClientRect();
          return [x, y, width, height].map(Math.round).join(" ");
        });
        if (seen.at(-1) !== at.join(" / ")) seen.push(at.join(" / "));
        requestAnimationFrame(look);
      };
      look();
    });
    await controls.getByRole("button", { name: "Begin" }).click();
    // Each ayah in turn, and then the two joined, from memory.
    for (let i = 0; i < 3; i++) {
      await controls.getByRole("button", { name: "Check me" }).click({ timeout: 30_000 });
      await controls.getByRole("button", { name: "I had it" }).click({ timeout: 30_000 });
    }
    await expect(controls).toContainText("Marked on your page");
    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toHaveLength(1);
  });
}

test("the page options are remembered, and covered words come back with a tap", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openMushaf(page, 562);
  const option = (name: string) => panel(page).getByRole("switch", { name });
  await option("Tajwid colours").click();
  await expect(page.locator(".leaf.tajwid")).toHaveCount(0);
  await option("Larger page").click();
  await expect(page.locator(".leaf")).toHaveCount(1);
  await page.reload();
  await expect(option("Tajwid colours")).toHaveAttribute("aria-checked", "false");
  await expect(option("Larger page")).toHaveAttribute("aria-checked", "true");
  await option("Cover the words").click();
  await expect(word(page, "67:1", 1).locator("i")).toHaveCSS("opacity", "0");
  await word(page, "67:1", 1).click();
  await expect(word(page, "67:1", 1).locator("i")).toHaveCSS("opacity", "1");
});

test("the reciter can be changed from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openMushaf(page, 604);
  const reciter = panel(page).getByRole("button", { name: /^Reciter:/ });
  await reciter.click();
  const menu = page.getByRole("menu", { name: "Reciter" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(reciter).toBeFocused();
});

for (const [width, height] of [
  [360, 740],
  [390, 844],
  [844, 390],
  [820, 1180],
  [1100, 800],
  [1280, 800],
  [1920, 1080],
] as const) {
  test(`everything fits at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openMushaf(page, 562);
    const problems = () =>
      page.evaluate(() => {
        const out: string[] = [];
        const root = document.documentElement;
        if (root.scrollWidth > innerWidth || root.scrollHeight > innerHeight) out.push("the page scrolls");
        const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const book = box(".book");
        const panel = box(".panel");
        const big = document.querySelector(".stage")!.hasAttribute("data-big");
        if (book.left < -0.5 || book.right > innerWidth + 0.5) out.push(`book ${book.left} to ${book.right}`);
        if (panel.bottom > innerHeight + 0.5 || panel.right > innerWidth + 0.5) out.push("the panel is cut off");
        const beside = panel.left >= book.right - 8;
        if (!big && !beside && book.bottom > panel.top + 0.5) out.push("the panel covers the book");
        for (const b of document.querySelectorAll<HTMLElement>(".panel button, .where button")) {
          if (b.scrollWidth > b.clientWidth + 1) out.push(`"${b.textContent}" is cut off`);
        }
        for (const l of document.querySelectorAll<HTMLElement>(".tx")) {
          const first = l.firstElementChild!.getBoundingClientRect();
          const last = l.lastElementChild!.getBoundingClientRect();
          const leaf = l.closest(".leaf")!.getBoundingClientRect();
          if (first.right > leaf.right + 0.5 || last.left < leaf.left - 0.5) out.push("a line runs off its page");
        }
        return out;
      });
    await expect.poll(problems).toEqual([]);
    await panel(page).getByRole("button", { name: "Memorize" }).click();
    await expect.poll(problems).toEqual([]);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`no serious accessibility violations (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openMushaf(page, 604);
    const serious = async () =>
      (await new AxeBuilder({ page }).analyze()).violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(" ")) }));
    expect(await serious()).toEqual([]);
    await page.getByRole("button", { name: /Open the index/ }).click();
    await page.waitForFunction(() =>
      document.querySelector("dialog[open]")?.getAnimations().every((a) => a.playState === "finished"),
    );
    expect(await serious()).toEqual([]);
  });
}

test("only the page fonts come from elsewhere, and there are no cookies", async ({ page, context }) => {
  const hosts = new Set<string>();
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (/^https?:$/.test(url.protocol) && url.hostname !== "localhost") hosts.add(url.host);
  });
  await openMushaf(page, 604);
  await word(page, "113:1", 1).click();
  await expect(word(page, "113:1", 1)).toHaveClass(/\bnow\b/);
  expect([...hosts]).toEqual([FONT_HOST]);
  expect(await context.cookies()).toEqual([]);
});

test("says so when the page fonts cannot be reached, and tries again", async ({ page }) => {
  let down = true;
  await page.route(`https://${FONT_HOST}/**`, (route) => (down ? route.abort() : route.fallback()));
  await page.goto("/#page-562");
  await expect(page.getByText("The mushaf did not load.")).toBeVisible();
  down = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator('.leaf[data-p="562"]')).toBeVisible();
});
