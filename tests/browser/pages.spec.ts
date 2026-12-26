import days from "../../src/data/days.json" with { type: "json" };
import known from "../../src/data/known.json" with { type: "json" };
import { ALBUMS, ARTIST, BUSY, IDA, MISSING, NEIGHBOUR, NIGHT_FERRY, NO_COVER, OLD_ARTIST } from "../world.mjs";
import { DAY, NIGHT } from "../../src/lib/colours";
import { recordOf, type Days } from "../../src/lib/days";
import { expect, test } from "./fixtures";

const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

test("home opens in the site's own colours, and a stripe opens its record and brings its colours", async ({ page, isMobile }) => {
  await page.goto("/");
  const today = await page.locator(".day h2").innerText();
  await expect(page.getByText("Record of the day", { exact: true })).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("background-color", rgb(DAY.bg));
  const stripe = page.locator(".stripes li").nth(2);
  const label = (await stripe.getByRole("link").getAttribute("aria-label"))!; // "Title, artist, year"
  if (isMobile) await stripe.tap();
  else await stripe.hover();
  await expect(stripe).toHaveAttribute("data-on", "true");
  await expect.poll(async () => label.startsWith(`${await page.locator(".say h2").innerText()}, `)).toBe(true);
  await expect(page.locator("body")).not.toHaveCSS("background-color", rgb(DAY.bg));
  await page.getByRole("button", { name: "Back to the record of the day" }).click();
  await expect(page.locator(".day h2")).toHaveText(today);
  await expect(page.locator("body")).toHaveCSS("background-color", rgb(DAY.bg));
});

test("the record of the day is the same on the home page and for other programs, and both can be cached", async ({ page, request, isMobile }) => {
  test.skip(isMobile, "the same everywhere");
  const answer = await request.get("/api/record-of-the-day");
  const day = await answer.json();
  const [id, title, artist, year] = recordOf(days as unknown as Days, day.date);
  expect(day).toMatchObject({ title, artist, year, colour: expect.stringMatching(/^#[0-9a-f]{6}$/), page: expect.stringContaining(`/album/${id}`), cover: expect.stringContaining(`/cover/${id}/640.webp`) });
  expect(answer.headers()["cache-control"]).toMatch(/s-maxage=[1-9]/);
  await page.goto("/");
  await expect(page.locator(".day h2")).toHaveText(title);
  if (day.line) await expect(page.locator(".heard-on")).toHaveText(day.line);
});

test("other programs get a limited number of answers a minute", async ({ request, isMobile }) => {
  test.skip(isMobile, "the same everywhere");
  const headers = { "x-real-ip": "203.0.113.7" };
  const all = [];
  for (let i = 0; i < 65; i++) all.push(await request.get("/api/random", { headers })); // a new minute may begin on the way
  const refused = all.find((r) => r.status() === 429)!;
  expect(all.filter((r) => r.ok()).length).toBeGreaterThanOrEqual(30);
  expect(Number(refused.headers()["retry-after"])).toBeGreaterThan(0);
  expect(await all[0]!.json()).toMatchObject({ title: expect.any(String), year: expect.any(Number), page: expect.stringContaining("/album/") });
});

test("surprise me never picks a single", async ({ request, isMobile }) => {
  test.skip(isMobile, "the same everywhere");
  const singles = new Set<string>(known.singles);
  const picked = await Promise.all(Array.from({ length: 60 }, () => request.get("/api/surprise").then((r) => r.json())));
  for (const { id, title } of picked) expect(singles.has(id), title).toBe(false);
});

test("large screens: everything lines up, and header, cover, stripes and caption fill the window", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a large screen");
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
  await page.setViewportSize({ width: 2560, height: 1265 });
  await page.goto("/");
  for (const part of [".top", ".hero", ".caption", "footer"]) expect(await box(part), part).toMatchObject({ x: 500, width: 1560 });
  expect((await box(".big")).width).toBeCloseTo(640);
  expect(await box(".stripes")).toMatchObject({ width: 2560, height: 380 });
  const { y, height } = await box(".caption");
  expect(y + height).toBeLessThanOrEqual(1265);
  expect(y + height).toBeGreaterThan(1200);
  for (const [width, high] of [[2560, 900], [1920, 950], [1600, 770]] as const) {
    await page.setViewportSize({ width, height: high });
    const row = await box(".stripes");
    expect(row.y + row.height, `${width} x ${high}`).toBeLessThanOrEqual(high);
  }
});

test("home: cover and stripes fit into the window of a laptop, with every title", async ({ page, isMobile }) => {
  test.skip(isMobile, "needs a large screen");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const stripes = page.locator(".stripes li");
  for (let i = 0; i < await stripes.count(); i++) {
    await stripes.nth(i).getByRole("link").focus();
    await page.keyboard.press("Shift"); // the focus counts as coming from the keyboard
    await stripes.nth(i).getByRole("link").blur();
    await stripes.nth(i).getByRole("link").focus();
    await expect(stripes.nth(i)).toHaveAttribute("data-on", "true");
    const ends = await page.evaluate(() => [".big", ".stripes"].map((s) => document.querySelector(s)!.getBoundingClientRect().bottom + scrollY));
    expect(Math.max(...ends), `record ${i + 1}`).toBeLessThanOrEqual(900);
  }
});

test("pages without a cover have the site's own colours, dark on a dark device", async ({ page }) => {
  for (const [colorScheme, theme] of [["light", DAY], ["dark", NIGHT]] as const) {
    await page.emulateMedia({ colorScheme });
    for (const path of ["/", "/explore", "/explore/colour", "/explore/years", "/about", "/favorites", "/crate", "/privacy", `/album/${MISSING}`]) {
      await page.goto(path);
      await expect(page.locator("body"), path).toHaveCSS("background-color", rgb(theme.bg));
      await expect(page.locator("body"), path).toHaveCSS("color", rgb(theme.ink));
    }
  }
});

test("an artist page shows the albums, most played first, and can sort them by year", async ({ page }) => {
  await page.goto(`/artist/${ARTIST.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ARTIST.name);
  const titles = page.locator(".covers b");
  await expect(titles).toHaveCount(12);
  await expect(titles.first()).toHaveText("Night Ferry");
  await page.getByRole("button", { name: /Show all/ }).click();
  await expect(titles).toHaveCount(14); // without the live album
  await page.getByRole("button", { name: "Year" }).click();
  await expect(titles.first()).toHaveText("Harbour Tapes 13");
  await expect(page.locator(".stripes li").first().getByRole("link")).toHaveAttribute("aria-label", /Night Ferry/); // oldest first
  await expect(page.getByRole("link", { name: NEIGHBOUR.name })).toBeVisible();
});

test("the text from Wikipedia is cleaned up and the year isn't said twice", async ({ page }) => {
  await page.goto(`/artist/${ARTIST.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ARTIST.name);
  await expect(page.locator(".bio").first()).toContainText("from Harbour Town; they were formed in 1990.");
  await expect(page.locator(".say")).toContainText("Harbour Town");
  await expect(page.locator(".say")).not.toContainText("formed 1990");
});

test("credits: the band first, design last, no legal entries, numbers only for some tracks", async ({ page }) => {
  await page.goto(`/album/${NIGHT_FERRY}`);
  const credits = page.locator(".credits");
  await expect(credits).toContainText("Ada Winter vocals. Ida Moss bass (2). Tom Reed producer. Mia Frost design.");
  await expect(credits).not.toContainText("Ltd.");
  await expect(credits.getByRole("link")).toHaveCount(1); // only Ida Moss is on another album
});

test("a name in the credits leads to the person's other albums", async ({ page }) => {
  await page.goto(`/album/${NIGHT_FERRY}`);
  await page.getByRole("link", { name: "Ida Moss" }).click();
  await expect(page).toHaveURL(new RegExp(`/person/${IDA}`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ida Moss");
  await expect(page.locator(".covers li", { hasText: "Other Rooms" })).toContainText("Producer");
  await expect(page.locator(".covers li", { hasText: "Ida Alone" })).toBeVisible();
});

test("from an artist to an album and back, to the same place", async ({ page }) => {
  await page.goto(`/artist/${ARTIST.id}`);
  const album = page.locator(`.covers a[href="/album/${ALBUMS[1]!.id}"]`);
  await album.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await album.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ALBUMS[1]!.title);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ARTIST.name);
  await expect(page.locator(".fly, .wash")).toHaveCount(0);
  expect(Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(5);
});

test("an album without a cover shows its title instead", async ({ page }) => {
  await page.goto(`/album/${NO_COVER}`);
  await expect(page.locator(".big .sleeve")).toHaveText("Other Rooms");
});

test("the big cover is there at once, and the sharp one takes its place without a gap or a jump", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((go) => { release = go; });
  await page.route("**/640.webp", async (route) => { await held; await route.continue(); });
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage as (...args: unknown[]) => void;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      Object.assign(this.canvas, { from: (args[0] as HTMLImageElement).src });
      draw.apply(this, args);
    };
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/album/${NIGHT_FERRY}`);
  // The file on the screen: of the picture, or of the one its copy was drawn from
  const cover = page.locator(".big [data-cover]");
  const file = () => cover.evaluate((el: HTMLImageElement | (HTMLCanvasElement & { from?: string })) => (el instanceof HTMLCanvasElement ? el.from : el.complete && el.currentSrc) || "");
  await expect(cover).toHaveCount(1); // the loading page has gone
  await expect.poll(file).toContain("/320.webp");
  const before = await cover.boundingBox();
  // From here on, every frame must show a loaded picture or its drawn copy
  await page.evaluate(() => {
    const seen = { empty: 0 };
    Object.assign(window, { seen });
    const look = () => {
      const el = document.querySelector(".big [data-cover]");
      if (!(el instanceof HTMLCanvasElement) && !(el instanceof HTMLImageElement && el.complete && el.naturalWidth)) seen.empty++;
      requestAnimationFrame(look);
    };
    look();
  });
  release();
  await expect.poll(file).toContain("/640.webp");
  expect(await page.evaluate(() => (window as unknown as { seen: { empty: number } }).seen.empty)).toBe(0);
  expect(await cover.boundingBox()).toEqual(before);
});

test("an old Spotify link leads to the new address", async ({ page }) => {
  await page.goto(`/artist/${OLD_ARTIST}`);
  await expect(page).toHaveURL(`/artist/${ARTIST.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(ARTIST.name);
});

test("when no service answers, there is a message within 8 seconds", async ({ page }) => {
  const start = Date.now();
  await page.goto(`/album/${BUSY}`, { waitUntil: "commit" });
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible({ timeout: 10_000 });
  expect(Date.now() - start).toBeLessThan(9000); // 8, and a little for the browser
});

test("addresses that lead nowhere say so", async ({ page }) => {
  await page.goto(`/album/${MISSING}`);
  await expect(page.getByRole("heading", { name: "Nothing found" })).toBeVisible();
  const answer = await page.goto("/album/no-id-at-all");
  expect(answer!.status()).toBe(404);
});

test("nothing is wider than the screen", async ({ page }) => {
  for (const path of ["/", `/artist/${ARTIST.id}`, `/album/${NIGHT_FERRY}`, `/person/${IDA}`, "/favorites", "/crate", "/explore", "/explore/colour?c=2040c0", "/explore/years?year=1991", "/explore/connected?from=5441c29d-3602-4898-b1a1-b77fa23b8e50&to=561d854a-6a28-4aa7-8c99-323e6ce46c2a", "/about", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
