import { expect, test, type Page } from "@playwright/test";
import { openHome } from "./helpers";

test.setTimeout(90_000);

const COUNT_TIMEOUT = 10_000;

/** Listeners the API reports for one station, read through the e2e hook. */
function stationListeners(page: Page, id: string): Promise<number | null> {
  return page.evaluate((sid) => {
    const p = window.__tilawah!.presence.getState().presence;
    return p?.stations?.find((s) => s.id === sid)?.listeners ?? null;
  }, id);
}

test("choose a station, join it, switch while listening, and keep the choice", async ({ page }) => {
  await openHome(page);
  const cards = page.getByTestId("station-cards");
  await expect(cards.locator("article")).toHaveCount(2);
  await expect(cards.locator('article[aria-current="true"]')).toHaveAttribute("data-station", "dev");

  // The arrow picks the second station, and the address becomes its link.
  await cards.locator('article[data-station="dev"]').getByRole("button", { name: "Next reciter" }).click();
  await expect(cards.locator('article[aria-current="true"]')).toHaveAttribute("data-station", "dev-2");
  await expect(page).toHaveURL(/\?station=dev-2$/);

  await page.getByRole("button", { name: "Join the recitation" }).click();
  await expect(page.getByRole("status")).toHaveText("In sync", { timeout: 10_000 });
  await expect(page.getByTestId("reciter-button")).toContainText("second station");
  await expect.poll(() => stationListeners(page, "dev-2"), { timeout: COUNT_TIMEOUT }).toBe(1);

  // ← moves to the first station: the old one fades, the new one syncs.
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("status")).toHaveText("Switching…");
  await expect(page.getByRole("status")).toHaveText("In sync", { timeout: 10_000 });
  await expect(page.getByTestId("reciter-button")).not.toContainText("second station");
  await expect(page).toHaveURL(/\/$/);
  await expect.poll(() => stationListeners(page, "dev"), { timeout: COUNT_TIMEOUT }).toBe(1);
  await expect.poll(() => stationListeners(page, "dev-2"), { timeout: COUNT_TIMEOUT }).toBe(0);
  // The volume comes back up once the new station plays.
  await expect
    .poll(() => page.evaluate(() => Math.max(...window.__tilawah!.audio().map((a) => a.volume))), { timeout: 5000 })
    .toBe(1);

  // The list switches too.
  await page.getByTestId("reciter-button").click();
  await page.getByRole("option", { name: /second station/ }).click();
  await expect(page.getByRole("status")).toHaveText("In sync", { timeout: 10_000 });
  await expect(page.getByTestId("reciter-button")).toContainText("second station");

  // A swipe on the dock goes back.
  const dock = page.getByTestId("dock-panel");
  const box = (await dock.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.3, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3 + 60, y + 2, { steps: 5 });
  await expect(page.getByTestId("peek-left")).toContainText("Development tone");
  await page.mouse.move(box.x + box.width * 0.3 + 140, y + 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole("status")).toHaveText("In sync", { timeout: 10_000 });
  await expect(page.getByTestId("reciter-button")).not.toContainText("second station");

  // The device remembers the last station; a link overrides it.
  await page.getByRole("button", { name: "Leave" }).click();
  await page.goto("/");
  await expect(cards.locator('article[aria-current="true"]')).toHaveAttribute("data-station", "dev");
  await page.goto("/?station=dev-2");
  await expect(cards.locator('article[aria-current="true"]')).toHaveAttribute("data-station", "dev-2");
});
