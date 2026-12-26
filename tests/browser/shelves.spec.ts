// Tests for Search by colour and Travel through the years.
// Run by npm test.
import famous from "../../src/data/famous.json" with { type: "json" };
import { DAY } from "../../src/lib/colours";
import { expect, test } from "./fixtures";

type Album = [id: string, title: string, artist: string, year: number, listeners: number];
const albums = famous.albums as Album[];
const background = (page: import("@playwright/test").Page) => page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor);
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

test("colour: a tap on the field finds records, colours the page and changes the address", async ({ page }) => {
  await page.goto("/explore/colour");
  await expect(page.locator(".stripes:not(.old) li")).toHaveCount(20);
  expect(await background(page)).toBe(rgb(DAY.bg));
  const before = await page.locator(".now h2").innerText();
  const field = (await page.locator(".field").boundingBox())!;
  await page.mouse.click(field.x + field.width * 0.13, field.y + field.height * 0.3);
  await expect(page).toHaveURL(/\?c=[0-9a-f]{6}$/);
  const hex = `#${new URL(page.url()).searchParams.get("c")}`;
  await expect(page.locator("body")).toHaveCSS("background-color", rgb(hex));
  await expect(page.locator(".now h2")).not.toHaveText(before);
  // The link shows someone else the same
  const titles = () => page.locator(".stripes:not(.old) li a").evaluateAll((all) => all.map((a) => a.getAttribute("aria-label")));
  const mine = await titles();
  await page.goto(page.url());
  await expect(page.locator("body")).toHaveCSS("background-color", rgb(hex));
  expect(await titles()).toEqual(mine);
});

test("colour: the keyboard moves through the field, and another record leaves the page in the chosen colour", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a keyboard");
  await page.goto("/explore/colour?c=2040c0");
  const hue = page.getByRole("slider", { name: "Hue" });
  const light = page.getByRole("slider", { name: "Lightness" });
  const [was, high] = [Number(await hue.inputValue()), Number(await light.inputValue())];
  await hue.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  expect(Number(await hue.inputValue())).toBeCloseTo(was + 2, 1);
  expect(Number(await light.inputValue())).toBeCloseTo(high + 2, 1);
  await expect(page).not.toHaveURL(/c=2040c0/);
  const colour = await background(page);
  await page.locator(".stripes:not(.old) li").nth(5).hover();
  await expect(page.locator(".stripes:not(.old) li").nth(5)).toHaveAttribute("data-on", "true");
  expect(await background(page)).toBe(colour);
});

test("colour: equally good covers come best known first, and a wrong colour is refused", async ({ request, isMobile }) => {
  test.skip(isMobile, "the same everywhere");
  const { items } = await (await request.get("/api/colour?c=f08030")).json();
  expect(items[0].title).toBe("channel ORANGE");
  expect(items).toHaveLength(20);
  expect(new Set(items.map((i: { id: string }) => i.id)).size).toBe(20);
  expect((await request.get("/api/colour?c=orange")).status()).toBe(400);
});

test("years: the arrow keys go through the years, and the page takes their colours", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a keyboard");
  await page.goto("/explore/years");
  await expect(page.getByRole("slider", { name: "Year" })).toHaveValue("1960");
  expect(await background(page)).toBe(rgb(DAY.bg));
  await page.keyboard.press("ArrowLeft"); // nothing comes before 1960
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight"); // nothing has the focus yet
  await page.getByRole("slider", { name: "Year" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("slider", { name: "Year" })).toHaveValue("1964");
  await expect(page).toHaveURL("/explore/years?year=1964");
  const best = albums.find((a) => a[3] === 1964)!;
  await expect(page.locator(".now h2")).toHaveText(best[1]);
  await expect(page.locator("body")).not.toHaveCSS("background-color", rgb(DAY.bg));
});

test("years: a quick drag doesn't make the page flash", async ({ page }) => {
  await page.goto("/explore/years");
  await page.waitForLoadState("networkidle");
  const changes = await page.evaluate(async () => {
    const slider = document.querySelector<HTMLInputElement>(".travel .slide")!;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    let [count, last] = [0, getComputedStyle(document.body).backgroundColor];
    const end = performance.now() + 2000;
    for (let year = 1961; performance.now() < end; year++) {
      set.call(slider, String(1960 + (year % 60)));
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((go) => setTimeout(go, 30));
      const now = getComputedStyle(document.body).backgroundColor;
      if (now !== last) count++;
      last = now;
    }
    return count;
  });
  expect(changes).toBeGreaterThan(1);
  expect(changes).toBeLessThanOrEqual(6); // in two seconds
});

test("years: a year with few records shows only those, a full one the 20 most played", async ({ page }) => {
  await page.goto("/explore/years?year=1962");
  const row = page.getByRole("list", { name: "Most played records of 1962" }).getByRole("listitem");
  await expect(row).toHaveCount(albums.filter((a) => a[3] === 1962).length);
  await page.getByRole("button", { name: "Next year" }).click();
  await expect(page.getByRole("list", { name: "Most played records of 1963" })).toBeVisible();
  await page.goto("/explore/years?year=1977");
  await expect(page.getByRole("list", { name: "Most played records of 1977" }).getByRole("listitem")).toHaveCount(20);
});

test("years: dragging loads no covers on the way, and the way back leads to the same year", async ({ page }) => {
  await page.goto("/explore/years");
  await page.waitForLoadState("networkidle");
  const loaded: string[] = [];
  page.on("request", (r) => { const id = /\/cover\/([^/]+)\//.exec(r.url())?.[1]; if (id) loaded.push(id); });
  const slider = page.getByRole("slider", { name: "Year" });
  for (let year = 1961; year <= 1990; year++) await slider.fill(String(year));
  await expect(page).toHaveURL(/year=1990$/);
  await expect(page.locator(".stripes:not(.old) [data-on] .cover")).toBeVisible();
  const passed = new Set(albums.filter((a) => a[3] > 1960 && a[3] < 1990).map((a) => a[0]));
  expect(loaded.filter((id) => passed.has(id))).toEqual([]);
  await expect(page.locator(".old")).toHaveCount(0);
  await page.getByRole("link", { name: "Open album" }).click();
  await expect(page).toHaveURL(/\/album\//);
  await page.goBack();
  await expect(slider).toHaveValue("1990");
  await expect(page.getByRole("list", { name: "Most played records of 1990" })).toBeVisible();
});

test("colour and years fit into the window of a laptop", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a large screen");
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of ["/explore/colour", "/explore/years"]) {
    await page.goto(path);
    const { y, height } = (await page.locator(".now .button").first().boundingBox())!;
    expect(y + height, path).toBeLessThanOrEqual(900);
  }
});

test("with reduced motion the records change at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/explore/years?year=1970");
  await page.getByRole("button", { name: "Next year" }).click();
  await expect(page.getByRole("list", { name: "Most played records of 1971" })).toBeVisible();
  expect(await page.locator(".old, .wash").count()).toBe(0);
});
