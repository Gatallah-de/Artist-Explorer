import { ARTIST, NIGHT_FERRY, OLD_ARTIST } from "../world.mjs";
import type { Page } from "@playwright/test";
import { DAY } from "../../src/lib/colours";
import { pack } from "../../src/lib/crate";
import type { Favorite } from "../../src/lib/favorites";
import { expect, test } from "./fixtures";

const saved = (page: Page): Promise<Favorite[]> => page.evaluate(() => JSON.parse(localStorage.getItem("ae:favorites:v2") ?? "[]"));
const save = (page: Page, list: Favorite[]) => page.evaluate((all) => localStorage.setItem("ae:favorites:v2", JSON.stringify(all)), list);
const FERRY: Favorite = { kind: "album", id: NIGHT_FERRY, title: "Night Ferry", cover: NIGHT_FERRY };
const SINGER: Favorite = { kind: "artist", id: ARTIST.id, title: ARTIST.name };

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

test("favourites can be shared as a link, which others can take single records from", async ({ page, isMobile }) => {
  await page.goto("/about");
  await save(page, [SINGER, FERRY]);
  await page.addInitScript(() => {
    const keep = (link: string) => { (window as unknown as { link: string }).link = link; };
    Object.defineProperty(navigator, "share", { value: async ({ url }: { url: string }) => keep(url), configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (url: string) => keep(url) } });
  });
  await page.goto("/favorites");
  await page.getByRole("button", { name: "Share" }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { link?: string }).link)).toContain("/crate#");
  const link = await page.evaluate(() => (window as unknown as { link: string }).link);

  // Someone else, who has one of the two under another name
  const own: Favorite = { ...SINGER, title: "My favourite singer" };
  await save(page, [own]);
  const list = link.split("#")[1]!;
  const asked: string[] = [];
  page.on("request", (r) => asked.push(r.url().split("#")[0]!));
  await page.goto(link);
  await expect(page.locator(".stripes li")).toHaveCount(2);
  await expect(page.locator("body")).toHaveCSS("background-color", `rgb(${[1, 3, 5].map((i) => parseInt(DAY.bg.slice(i, i + 2), 16)).join(", ")})`);
  const stripe = page.locator(".stripes li").nth(1);
  if (isMobile) await stripe.tap();
  else await stripe.hover();
  await page.locator(".say").getByRole("button", { name: "Add to favourites" }).click();
  const added = page.locator(".say").getByRole("button", { name: "In your favourites" });
  await added.click({ force: true }); // a second click removes nothing
  await page.getByRole("button", { name: `In your favourites: ${ARTIST.name}` }).click({ force: true });
  expect(await saved(page)).toEqual([own, FERRY]);
  expect(asked.filter((url) => url.includes(list))).toEqual([]);
});

test("a broken link to a crate says so", async ({ page }) => {
  await page.goto(`/crate#${pack([FERRY]).slice(0, -6)}`);
  await expect(page.getByText("This link is broken or incomplete.")).toBeVisible();
});

test("favourites can be downloaded as a picture, also where a fallback font is missing", async ({ page }) => {
  await page.addInitScript(() => { document.fonts.load = () => Promise.reject(new DOMException("no Arial", "NetworkError")); });
  await page.goto("/about");
  await save(page, [SINGER, FERRY]);
  await page.goto("/favorites");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download a picture" }).click();
  expect((await download).suggestedFilename()).toBe("back-cover.png");
});
