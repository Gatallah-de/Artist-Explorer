// Tests for the crate on Explore and the turning sleeve on About.
// Run by npm test.
import { expect, test } from "./fixtures";

const turning = "[data-turn] .turning";

test("about: the sleeve turns over once per visit, and the text doesn't wait for it", async ({ page }) => {
  await page.goto("/about", { waitUntil: "commit" });
  await expect(page.locator(turning)).toBeVisible();
  // While it turns, nothing around the text moves or fades
  const text = await page.getByText("Back Cover shows who played").evaluate((el) => {
    const moved: string[] = [];
    for (let at: Element | null = el; at; at = at.parentElement) {
      const { opacity, transform, visibility } = getComputedStyle(at);
      if (opacity !== "1" || transform !== "none" || visibility !== "visible") moved.push(at.className);
    }
    return moved;
  });
  expect(text).toEqual([]);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "About" })).toBeVisible();
  await expect(page.locator(turning)).toHaveCount(0);
});

test("about: the sleeve also turns when the page is opened from another one, but only then", async ({ page }) => {
  await page.goto("/explore");
  const menu = page.getByRole("navigation");
  await menu.getByRole("link", { name: "About" }).click();
  await expect(page.locator(turning)).toBeVisible();
  await menu.getByRole("link", { name: "Explore" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Explore" })).toBeVisible();
  await menu.getByRole("link", { name: "About" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "About" })).toBeVisible();
  await expect(page.locator(turning)).toHaveCount(0);
});

test("about: each line of the barcode names its album", async ({ page, isMobile }) => {
  await page.goto("/about");
  const lines = page.locator(".bars li");
  const name = page.locator(".barcode p");
  await expect(lines).toHaveCount(20);
  await expect(name).toContainText("Album and artist pages take their colours");
  if (isMobile) {
    await lines.nth(2).tap();
    await expect(name).toContainText("Ziggy Stardust");
    await expect(page).toHaveURL("/about"); // the name is the link
    await expect(name.getByRole("link")).toHaveAttribute("href", /^\/album\//);
    return;
  }
  await lines.nth(2).hover();
  await expect(name).toContainText("Ziggy Stardust");
  await lines.nth(0).getByRole("link").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(lines.nth(2).getByRole("link")).toBeFocused();
  await expect(name).toContainText("Ziggy Stardust");
});

test("explore: the sleeve comes up and leads to the search", async ({ page, isMobile }) => {
  await page.goto("/explore");
  await expect(page.getByRole("heading", { name: "How are they connected?" })).toHaveCount(1);
  await expect(page.locator(".slot")).toHaveCount(3);
  const slot = page.locator(".slot").first();
  const link = slot.getByRole("link");
  const field = page.getByRole("combobox", { name: "Person or band", exact: true });
  if (isMobile) {
    await link.tap();
    await expect(slot).toHaveAttribute("data-up", "true");
    await expect(field).not.toBeFocused();
    await link.tap();
  } else {
    await slot.hover();
    await expect(slot).toHaveAttribute("data-up", "true");
    await link.focus();
    await page.keyboard.press("Enter");
  }
  await expect(field).toBeFocused();
});

test("explore: the other sleeves lead to their pages", async ({ page, isMobile }) => {
  for (const name of ["Search by colour", "Travel through the years"]) {
    await page.goto("/explore");
    const link = page.locator(".slot").filter({ hasText: name }).getByRole("link");
    if (isMobile) {
      await link.tap();
      await expect(page).toHaveURL("/explore"); // the first tap only brings it up
      await link.tap();
    } else await link.click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  }
});

test("explore: with three sleeves, no vinyl reaches the next one", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // all of them are out
  await page.goto("/explore");
  for (const width of [390, 821, 1440, 1600, 2560]) {
    await page.setViewportSize({ width, height: 1000 });
    const gaps = await page.evaluate(() => {
      const [discs, slots] = [".disc", ".slot"].map((s) => [...document.querySelectorAll(s)].map((el) => el.getBoundingClientRect()));
      return slots!.slice(1).map((slot, i) => slot.left - discs![i]!.right);
    });
    expect(Math.min(...gaps), `${width} px`).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width} px`).toBeLessThanOrEqual(0);
  }
});

test("explore fills a large window, and everything fits", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a large screen");
  await page.setViewportSize({ width: 2560, height: 1265 });
  await page.goto("/explore");
  const crate = (await page.locator(".crate").boundingBox())!;
  const footer = (await page.locator("footer").boundingBox())!;
  expect(crate.width).toBeGreaterThan(2000); // wider than the rest, or its sleeves would stay small
  expect(footer.y - crate.y - crate.height).toBeLessThan(160);
  expect(footer.y + footer.height).toBeLessThanOrEqual(1265);
});

test("with reduced motion nothing moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/about");
  await expect(page.locator(".turning")).toBeHidden();
  await page.goto("/explore");
  const place = () => page.locator(".lift, .disc").evaluateAll((all) => all.map((el) => getComputedStyle(el).transform));
  const before = await place();
  expect(before).not.toContain("none"); // the sleeve is up from the start
  await page.locator(".slot").first().getByRole("link").focus();
  expect(await place()).toEqual(before);
});
