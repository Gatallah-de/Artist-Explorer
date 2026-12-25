import { ARTIST, NIGHT_FERRY, OLD_ARTIST } from "../world.mjs";
import { expect, test } from "./fixtures";

test("an album can be saved and removed again", async ({ page }) => {
  await page.goto(`/album/${NIGHT_FERRY}`);
  await page.getByRole("button", { name: "Add to favourites" }).click();
  await expect(page.getByRole("button", { name: "In your favourites" })).toBeVisible();
  await page.goto("/favorites");
  await page.getByRole("button", { name: "Remove Night Ferry" }).click();
  await expect(page.getByText("Nothing saved yet")).toBeVisible();
});

test("a favourite from the old version is converted, and its backup stays", async ({ page }) => {
  const old = JSON.stringify([{ kind: "artist", id: OLD_ARTIST, title: ARTIST.name }]);
  await page.goto("/about");
  await page.evaluate((list) => localStorage.setItem("ae:favorites:v1", list), old);
  await page.goto("/favorites");
  await expect(page.locator(`.covers a[href="/artist/${ARTIST.id}"]`)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("ae:favorites:v1"))).toBe(old);
});
