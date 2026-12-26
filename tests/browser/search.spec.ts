// Tests for the search.
// Run by npm test.
import { ARTIST } from "../world.mjs";
import { expect, test } from "./fixtures";

test("well-known names show at once, before the server answers", async ({ page }) => {
  await page.route("**/api/search**", () => undefined); // never answers
  await page.goto("/");
  const field = page.getByRole("combobox").locator("visible=true").first();
  await field.click();
  await field.fill("blue");
  await expect(page.getByRole("option").first()).toContainText("Joni Mitchell, 1971");
});

test("other names come from the server, and the keyboard opens them", async ({ page }) => {
  await page.goto("/");
  const field = page.getByRole("combobox").locator("visible=true").first();
  await field.click();
  await field.fill(ARTIST.name);
  await expect(page.getByRole("option", { name: ARTIST.name })).toBeVisible();
  await field.press("ArrowDown");
  await field.press("Enter");
  await expect(page).toHaveURL(`/artist/${ARTIST.id}`);
});

test("says so when nothing is found", async ({ page }) => {
  await page.goto("/");
  const field = page.getByRole("combobox").locator("visible=true").first();
  await field.click();
  await field.fill("qqzzxx");
  await expect(page.getByText("Nothing found for “qqzzxx”")).toBeVisible();
});
