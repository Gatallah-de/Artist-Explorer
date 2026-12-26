// Tests that run in Safari's engine.
// Run by npm test.
import { ROWS } from "../world.mjs";
import { expect, test } from "./fixtures";

test("the first tap opens a stripe, the second one its page", async ({ page }) => {
  // Older versions of Safari don't say with a click what it came from
  await page.addInitScript(() => Object.defineProperty(PointerEvent.prototype, "pointerType", {
    get(this: PointerEvent) { return this.type === "click" ? undefined : this.type.startsWith("pointer") ? "touch" : ""; },
  }));
  const { by } = ROWS[1]!;
  await page.goto(`/artist/${by}`);
  await expect(page.locator("ul.stripes .blank")).toHaveCount(0);
  const stripe = page.locator("ul.stripes li").first();
  await expect(stripe).not.toHaveAttribute("data-on");
  await stripe.tap();
  await expect(stripe).toHaveAttribute("data-on", "true");
  await page.waitForTimeout(700); // time enough to open the page by mistake
  await expect(page).toHaveURL(new RegExp(`/artist/${by}`));
  await stripe.tap();
  await expect(page).toHaveURL(/\/album\//);
});
