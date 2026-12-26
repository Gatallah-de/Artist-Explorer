// Tests for link previews.
// Run by npm test.
import sharp from "sharp";
import { ARTIST, NIGHT_FERRY, NO_COVER } from "../world.mjs";
import { expect, test } from "./fixtures";

const SITE = ["/", "/explore", "/explore/colour", "/explore/years", "/explore/connected", "/about", "/favorites", "/crate", "/privacy"];
const COVER = [`/album/${NIGHT_FERRY}`, `/album/${NO_COVER}`, `/artist/${ARTIST.id}`, "/explore/colour?c=ff8800", "/explore/years?year=1977"];

for (const path of [...SITE, ...COVER]) test(`a link to ${path} has a title, a text and a picture of the size it says`, async ({ request, isMobile }) => {
  test.skip(isMobile, "the same everywhere");
  const html = await (await request.get(path, { headers: { "User-Agent": "WhatsApp/2.23.20.0" } })).text();
  const said = (name: string) => new RegExp(`<meta property="og:${name}" content="([^"]+)"`).exec(html)?.[1] ?? "";
  expect(said("title")).not.toBe("");
  expect(said("description")).not.toBe("");
  const address = new URL(said("image"));
  if (SITE.includes(path)) expect(address.pathname).toBe("/preview.png");
  else expect(address.pathname).toMatch(/^\/cover\/.+\/preview\.jpg$/);
  const picture = await (await request.get(address.pathname)).body();
  const { width, height, format } = await sharp(picture).metadata();
  expect([String(width), String(height)]).toEqual([said("image:width"), said("image:height")]);
  expect(["png", "jpeg"]).toContain(format);
  expect(picture.length).toBeLessThan(300_000);
  if (path === "/crate") expect([said("title"), said("description")]).toEqual(["A record crate", "Someone shared their favourite records with you."]);
});
