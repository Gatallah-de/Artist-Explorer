// Tests for playing songs.
// Run by npm test.
import { ARTIST, NIGHT_FERRY } from "../world.mjs";
import { expect, test } from "./fixtures";

test("Spotify loads only after a click, and only its songs have a button", async ({ page, outside }) => {
  await page.goto(`/album/${NIGHT_FERRY}`);
  await expect(page.getByText("3 of 4 songs can be played here.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Play Fog" })).toHaveCount(0);
  expect(outside).toEqual([]);
  await page.getByRole("button", { name: "Play Lamplight" }).click();
  await expect(page.locator(".player iframe")).toHaveAttribute("data-theme", "dark");
  expect(outside).toHaveLength(1);
});

test("plays on when the page changes, and closes", async ({ page }) => {
  await page.goto(`/album/${NIGHT_FERRY}`);
  await page.getByRole("button", { name: "Play Lamplight" }).click();
  await expect(page.getByRole("button", { name: "Pause Lamplight" })).toBeVisible();
  await expect(page.locator(".record")).toHaveAttribute("data-turning", "true");
  await page.locator(".player iframe").evaluate((frame) => { (window as any).same = frame; });
  await page.getByRole("link", { name: ARTIST.name }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ARTIST.name);
  expect(await page.locator(".player iframe").evaluate((frame) => (window as any).same === frame)).toBe(true);
  await page.getByRole("button", { name: "Close the player" }).click();
  await expect(page.locator(".player")).toHaveCount(0);
});

test("leaves by itself 5 seconds after the end of a song", async ({ page }) => {
  await page.goto(`/album/${NIGHT_FERRY}`);
  await page.getByRole("button", { name: "Play Lamplight" }).click();
  await expect(page.locator(".record")).toHaveAttribute("data-turning", "true");
  await page.evaluate(() => (window as any).spotify.end());
  await expect(page.locator(".record")).not.toHaveAttribute("data-turning", "true");
  await page.waitForTimeout(3000);
  await expect(page.locator(".player")).toBeVisible();
  await expect(page.locator(".player")).toHaveCount(0, { timeout: 4000 });
});

test("covers neither the footer nor Spotify's player with our button", async ({ page }) => {
  await page.goto(`/album/${NIGHT_FERRY}`);
  await page.getByRole("button", { name: "Play Lamplight" }).click();
  await expect(page.locator(".player iframe")).toBeVisible();
  await page.waitForTimeout(600); // slides in
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
  const [button, frame, last] = [await box(".shut"), await box(".player iframe"), await box("footer a >> nth=-1")];
  expect(last.y + last.height).toBeLessThanOrEqual(button.y);
  expect(button.y + button.height).toBeLessThanOrEqual(frame.y + 12); // it only touches the round corner
});
