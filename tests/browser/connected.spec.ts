// Tests for How are they connected.
// Run by npm test.
import { expect, test } from "./fixtures";

const BOWIE = "5441c29d-3602-4898-b1a1-b77fa23b8e50";
const DAVIS = "561d854a-6a28-4aa7-8c99-323e6ce46c2a";
const NIRVANA = "5b11f4ce-a62d-471e-81fc-a69a8278c7da";
const FOO_FIGHTERS = "67f66c07-6e61-4026-ade5-7e782fad3a5d";

test("two names, chosen with the keyboard, are connected over shared albums", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "Explore" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Explore" })).toBeVisible();
  const first = page.getByRole("combobox", { name: "Person or band", exact: true });
  const second = page.getByRole("combobox", { name: "Another person or band" });
  await first.fill("david bowie");
  await expect(page.getByRole("option", { name: /^David Bowie/ })).toBeVisible();
  await first.press("ArrowDown");
  await first.press("Enter");
  await expect(second).toBeFocused();
  await second.fill("miles davis");
  await expect(page.getByRole("option", { name: /^Miles Davis/ })).toBeVisible();
  await second.press("ArrowDown");
  await second.press("Enter");
  await expect(page).toHaveURL(`/explore/connected?from=${BOWIE}&to=${DAVIS}`);
  await expect(page.getByRole("heading", { name: "David Bowie and Miles Davis" })).toBeVisible();
  const people = page.locator(".chain .who a");
  await expect(people.first()).toHaveText("David Bowie");
  await expect(people.last()).toHaveText("Miles Davis");
  await expect(page.locator(".chain .shared dt").first()).toHaveText("David Bowie");
});

test("another way shows other people and has its own address", async ({ page }) => {
  await page.goto(`/explore/connected?from=${BOWIE}&to=${DAVIS}`);
  const chain = page.locator(".chain");
  const before = await chain.innerText();
  await page.getByRole("link", { name: "Another way" }).click();
  await expect(page).toHaveURL(/&way=2$/);
  await expect(page.getByText(/^Way 2 of/)).toBeVisible();
  expect(await chain.innerText()).not.toBe(before);
});

test("a band counts as its members", async ({ page }) => {
  await page.goto(`/explore/connected?from=${NIRVANA}&to=${FOO_FIGHTERS}`);
  await expect(page.locator(".result")).toContainText("has been in both bands.");
  await expect(page.locator(".chain .who a").first()).toHaveText("Nirvana");
});

test("names that aren't in the list are said to be missing", async ({ page }) => {
  await page.goto("/explore/connected?from=nobody&to=nothing");
  await expect(page.getByRole("heading", { name: "Not in our list" })).toBeVisible();
  await page.getByRole("combobox", { name: "Person or band", exact: true }).fill("zzqqxx");
  await expect(page.getByText("“zzqqxx” isn’t in our list.")).toBeVisible();
});

test("surprise me connects two names", async ({ page }) => {
  await page.goto("/explore");
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(page).toHaveURL(/from=.+&to=.+/);
  await expect(page.locator(".chain .shared").first()).toBeVisible();
});
