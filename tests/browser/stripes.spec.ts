// Tests for the row of stripes.
// Run by npm test.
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
/** Is the open cover itself there, not just its stripe? */
const coverIsAt = (page: Page, x: number, y: number) =>
  page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.matches("li[data-on] .cover") ?? false, [x, y]);

/** The open record is as wide as its cover, unless it is the first or last and nothing else can fill the gap. The row has no holes. */
async function expectTidy(page: Page, at: number, where: string) {
  const { cover, open, fill, holes, widest } = await page.evaluate(() => {
    const row = document.querySelector("ul.stripes")!;
    const boxes = [...row.children].map((li) => li.getBoundingClientRect());
    const li = row.querySelector<HTMLElement>("[data-on]")!;
    return {
      cover: li.querySelector(".cover")!.getBoundingClientRect().width, open: li.getBoundingClientRect().width, fill: li.dataset.fill,
      holes: boxes.slice(1).map((b, i) => Math.abs(b.left - boxes[i]!.right)), widest: boxes.at(-1)!.right - boxes[0]!.left - row.clientWidth,
    };
  });
  if (fill) expect([0, await page.locator("ul.stripes li").count() - 1], where).toContain(at);
  else expect(Math.abs(open - cover), where).toBeLessThan(1);
  expect(Math.max(...holes), where).toBeLessThan(1);
  expect(widest, where).toBeGreaterThan(-1);
}

for (const { count, by } of ROWS) {
  test(`${count} records: a mouse held still opens one, and is on its cover`, async ({ page, isMobile }) => {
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
        expect(await coverIsAt(page, x, y), where).toBe(true);
        await expectTidy(page, at, where);
        await page.mouse.move(x, 1);
      }
    }
  });

  test(`${count} records: a slow move opens every one in order${count >= 10 ? ", a quick one none" : ""}`, async ({ page, isMobile }) => {
    test.skip(isMobile, "needs a mouse");
    test.setTimeout(150_000);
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
    const all = Array.from({ length: count }, (_, i) => i);
    for (const [way, order] of [["right", all], ["left", [...all].reverse()]] as const) {
      const at = (x: number) => (way === "right" ? x : width - x);
      await page.mouse.move(at(1), y + height / 2);
      await page.waitForTimeout(800);
      // This one is open already. In a row that scrolls, the first ones can be out of sight at the start
      const first = await stripes.evaluateAll((list) => list.findIndex((li) => li.hasAttribute("data-on")));
      if (count < 40 || way === "left") expect(first).toBe(order[0]);
      await opened(page);
      const speed = count >= 10 ? 2 : 6; // px in 40 ms
      for (let x = 1; x < width; x += speed) {
        await page.mouse.move(at(x), y + height / 2);
        await page.waitForTimeout(40);
      }
      // It may have stopped while they were gliding: then the next movement counts
      await page.waitForTimeout(500);
      await page.mouse.move(at(width - 3), y + height / 2);
      await page.waitForTimeout(800);
      expect(await opened(page), way).toEqual(order.slice(order.indexOf(first) + 1));
    }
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
