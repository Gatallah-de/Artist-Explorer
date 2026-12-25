import type { Page } from "@playwright/test";
import { LATE, ROWS } from "../world.mjs";
import { expect, test } from "./fixtures";

/** Opens an artist and notes every record that opens from then on. */
async function openRow(page: Page, id: string) {
  await page.goto(`/artist/${id}`);
  const row = page.locator("ul.stripes");
  await row.scrollIntoViewIfNeeded();
  await expect(row.locator(".blank")).toHaveCount(0); // it reacts now, and its colours are there
  await page.evaluate(() => {
    const opened: number[] = [];
    Object.assign(window, { opened });
    const all = [...document.querySelectorAll("ul.stripes li")];
    new MutationObserver((changes) => {
      for (const { target } of changes) if ((target as HTMLElement).dataset.on) opened.push(all.indexOf(target as Element));
    }).observe(document.querySelector("ul.stripes")!, { subtree: true, attributeFilter: ["data-on"] });
  });
  return row.locator("li");
}
const opened = (page: Page) => page.evaluate(() => (window as unknown as { opened: number[] }).opened.splice(0));
const openIsAt = (page: Page, x: number, y: number) =>
  page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest("li")?.matches("[data-on]") ?? false, [x, y]);

for (const { count, by } of ROWS) {
  test(`${count} records: a mouse held still opens one, and stays on it`, async ({ page, isMobile }) => {
    test.skip(isMobile, "needs a mouse");
    test.setTimeout(90_000);
    const stripes = await openRow(page, by);
    const width = page.viewportSize()!.width;
    for (const at of new Set([0, Math.floor(count / 2), count - 1])) {
      for (const part of ["left", "middle", "right"]) {
        // Another record is open first: a neighbour, on either side
        const other = at === 0 ? 1 : at - 1;
        await stripes.nth(other).getByRole("link").focus();
        await page.keyboard.press("Shift"); // the focus counts as coming from the keyboard
        await stripes.nth(other).getByRole("link").blur();
        await stripes.nth(other).getByRole("link").focus();
        await expect(stripes.nth(other)).toHaveAttribute("data-on", "true");
        await page.waitForTimeout(700); // glide and scroll are over
        await opened(page);
        const before = (await stripes.nth(at).boundingBox())!;
        const x = Math.min(width - 1, { left: before.x + 1, middle: before.x + before.width / 2, right: before.x + before.width - 1 }[part]!);
        const y = before.y + before.height / 2;
        await page.mouse.move(x, y);
        await page.waitForTimeout(2000);
        const where = `stripe ${at + 1}, ${part}`;
        expect(await opened(page), where).toEqual([at]);
        expect(await openIsAt(page, x, y), where).toBe(true);
        expect((await stripes.nth(at).boundingBox())!.width, where).toBeGreaterThanOrEqual(Math.max(before.width, 300) - 1);
        await page.mouse.move(x, 1);
      }
    }
  });

  test(`${count} records: a slow move opens them in order${count >= 10 ? ", a quick one none" : ""}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "needs a mouse");
    test.setTimeout(60_000);
    const stripes = await openRow(page, by);
    const { y, height } = (await stripes.first().boundingBox())!;
    const width = page.viewportSize()!.width;
    if (count >= 10) {
      await page.mouse.move(0, y + 9);
      for (let x = 0; x < width; x += Math.max(40, width / count)) await page.mouse.move(x, y + 9);
      await page.mouse.move(width / 2, 1);
      await page.waitForTimeout(400);
      expect(await opened(page)).toEqual([]);
    }
    for (let x = 1; x < width; x += 4) {
      await page.mouse.move(x, y + height / 2);
      await page.waitForTimeout(12);
    }
    // It may have stopped while they were gliding: then the next movement counts
    await page.waitForTimeout(800);
    await page.mouse.move(width - 5, y + height / 2);
    await page.waitForTimeout(800);
    const order = await opened(page);
    expect(order.length).toBeGreaterThan(0);
    expect(order).toEqual([...new Set(order)].sort((a, b) => a - b)); // never back to one before
    expect(await openIsAt(page, width - 5, y + height / 2)).toBe(true);
  });
}

test("each stripe gets its colours as soon as they are there", async ({ page, isMobile }) => {
  test.skip(isMobile, "the slow cover is only slow once");
  await page.goto(`/artist/${LATE}`, { waitUntil: "commit" });
  const slow = page.locator("ul.stripes li").nth(1);
  await expect(page.locator("ul.stripes li i[data-late]").first()).toBeVisible();
  await expect(page.locator("ul.stripes .blank")).toHaveCount(1);
  await expect(slow.locator(".blank")).toHaveCount(1);
  await expect(page.locator("ul.stripes .blank")).toHaveCount(0);
});

test("the text stays visible while the page changes its colour", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a mouse");
  await openRow(page, ROWS[2]!.by);
  await page.evaluate(() => {
    const seen = { least: 1 };
    Object.assign(window, { seen });
    const look = () => {
      seen.least = Math.min(seen.least, ...[...document.querySelectorAll(".top, .say, .caption, .part")].map((el) => Number(getComputedStyle(el).opacity)));
      requestAnimationFrame(look);
    };
    look();
  });
  for (const n of [1, 4, 7]) {
    await page.locator("ul.stripes li").nth(n).hover();
    await page.waitForTimeout(600);
  }
  expect(await page.evaluate(() => (window as unknown as { seen: { least: number } }).seen.least)).toBe(1);
});
