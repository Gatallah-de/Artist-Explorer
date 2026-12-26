// Tests for the header in windows of every width between phone and laptop.
// Run by npm test.
import { expect, test } from "./fixtures";

test("nothing in the header overlaps between phone and laptop", async ({ page, isMobile }) => {
  test.skip(isMobile, "it sets the widths itself");
  for (const path of ["/", "/about"]) {
    await page.goto(path);
    for (let width = 600; width <= 1200; width += 20) {
      await page.setViewportSize({ width, height: 800 });
      const parts = page.locator(".top :is(.brand, nav a, input)");
      const boxes = await parts.evaluateAll((all) => all.map((el) => {
        const { left, right, top, bottom } = el.getBoundingClientRect();
        return { name: el.textContent || "search", left, right, top, bottom };
      }));
      expect(boxes.length).toBe(path === "/" ? 4 : 5);
      const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1)
        .filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
        .map((b) => `${a.name} and ${b.name}`));
      expect(overlaps, `${path}, ${width} px wide`).toEqual([]);
      expect(Math.max(...boxes.map((b) => b.right)), `${path}, ${width} px wide`).toBeLessThanOrEqual(width);
    }
  }
});
