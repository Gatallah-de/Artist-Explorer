import { expect, test } from "@playwright/test";
import stored from "../../src/data/colours.json" with { type: "json" };
import { cleanText, saysYears } from "../../src/lib/bio";
import { contrast, inkOn, themeOf, type Palette } from "../../src/lib/colours";
import { numberer } from "../../src/lib/credits";
import { best } from "../../src/lib/find";
import { isMbid, isSpotifyId, plain } from "../../src/lib/ids";
import { roleNames, shortRoles } from "../../src/lib/roles";

test("text on every page colour has enough contrast", () => {
  for (const palette of Object.values(stored) as unknown as Palette[]) {
    const { bg, hi, two } = themeOf(palette);
    for (const colour of [bg, hi, two]) expect(contrast(colour, inkOn(colour))).toBeGreaterThanOrEqual(4.5);
  }
});

test("brackets cut out of a Wikipedia text leave no traces", () => {
  expect(cleanText("Radiohead are Thom Yorke ; brothers Jonny and Colin Greenwood")).toBe("Radiohead are Thom Yorke; brothers Jonny and Colin Greenwood");
  expect(cleanText("Name () is a ( singer)")).toBe("Name is a (singer)");
  expect(cleanText("the band .38 Special and !!!")).toBe("the band .38 Special and !!!");
});

test("knows whether a text already gives the year", () => {
  expect(saysYears("They formed in Abingdon in 1985.", { group: true, begin: 1991 }).begin).toBe(true);
  expect(saysYears("They were big in the 1990s.", { group: true, begin: 1985 }).begin).toBe(false);
});

test("track numbers are left out if they would be a guess", () => {
  expect(numberer(["A", "B"], ["A", "B"])(2)).toBe(2);
  expect(numberer(["B", "A"], ["A", "B"])(1)).toBe(2);
  expect(numberer(["A", "A", "B"], ["A", "B"])(1)).toBeNull();
});

test("the original album comes before tributes and live records", () => {
  const list = [
    { id: "1", title: "Pink Moon: A Journey", by: "Someone", people: 900 },
    { id: "2", title: "Pink Moon", by: "Nick Drake", people: 800 },
    { id: "3", title: "Pink Moon (Live)", by: "Nick Drake", people: 850, variant: true },
  ];
  expect(best("album", "pink moon", list, (c) => c.people ?? 0).hits[0]!.id).toBe("2");
});

test("roles are short, and legal entries are no credits", () => {
  expect(roleNames({ type: "vocal", attributes: ["lead vocals"] })).toEqual(["vocals"]);
  expect(roleNames({ type: "phonographic copyright" })).toEqual([]);
  expect(shortRoles(["performer", "guitar family"])).toEqual(["guitar"]);
});

test("tells old and new addresses apart", () => {
  expect(isMbid("12fab6b9-4eaf-33b0-963e-cae03ac332fe")).toBe(true);
  expect(isSpotifyId("3yY2gUcIsjMr8hjo51PoJ8")).toBe(true);
  expect(isSpotifyId("12fab6b9-4eaf-33b0-963e-cae03ac332fe")).toBe(false);
  expect(plain("Björk – “Homogénic”!")).toBe("bjork homogenic");
});
