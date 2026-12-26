import { expect, test } from "@playwright/test";
import stored from "../../src/data/colours.json" with { type: "json" };
import days from "../../src/data/days.json" with { type: "json" };
import known from "../../src/data/known.json" with { type: "json" };
import { cleanText, saysYears } from "../../src/lib/bio";
import { contrast, DAY, difference, inkOn, NIGHT, themeOf, VISIBLE, visibleOn, type Palette } from "../../src/lib/colours";
import { connect, levelOf, mainRoles, type Graph, type Level } from "../../src/lib/connect";
import { MOST, pack, unpack } from "../../src/lib/crate";
import { numberer } from "../../src/lib/credits";
import { berlinDate, partsOf, recordOf, secondsLeft, type Days } from "../../src/lib/days";
import type { Favorite } from "../../src/lib/favorites";
import { best } from "../../src/lib/find";
import { isMbid, isSpotifyId, plain } from "../../src/lib/ids";
import { distance, hexFrom, roughly, strongest, toHex, toOklch } from "../../src/lib/oklch";
import { roleNames, shortRoles } from "../../src/lib/roles";

test("a stripe in the colour of the page can still be seen, others keep their colour", () => {
  for (const { bg } of [DAY, NIGHT, themeOf([["#000000", 60], ["#ffffff", 40]])]) {
    for (const hex of [bg, "#ffffff", "#000000", "#f4ecdc", "#101018", "#c8402f"]) {
      const seen = visibleOn(bg, hex);
      expect(difference(seen, bg)).toBeGreaterThanOrEqual(VISIBLE);
      expect(difference(seen, bg)).toBeLessThan(Math.max(VISIBLE + 3, difference(hex, bg) + 0.01));
      if (difference(hex, bg) >= VISIBLE) expect(seen).toBe(hex);
    }
  }
});

test("text on every page colour has enough contrast", () => {
  for (const palette of Object.values(stored) as unknown as Palette[]) {
    const { bg, hi, two } = themeOf(palette);
    for (const colour of [bg, hi, two]) expect(contrast(colour, inkOn(colour))).toBeGreaterThanOrEqual(4.5);
  }
  for (const { bg, ink, hi, two } of [DAY, NIGHT]) {
    for (const colour of [bg, two]) expect(contrast(colour, ink)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(hi, inkOn(hi))).toBeGreaterThanOrEqual(4.5);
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

/** People are the rows: album and role level of each credit. */
function graphOf(credits: [album: number, level: Level][][]): Graph {
  const albums = Math.max(...credits.flat().map(([a]) => a)) + 1;
  return {
    albumsOf: credits.map((all) => new Map(all)),
    peopleOn: Array.from({ length: albums }, (_, a) => new Map(credits.flatMap((all, p) => all.filter(([b]) => b === a).map(([, level]) => [p, level] as const)))),
  };
}

test("the shortest chain goes over musicians, even if one over a designer is shorter", () => {
  // 0 and 3 share a designer (4), but musicians lead there too, over one more album
  const graph = graphOf([[[0, 1], [3, 1]], [[0, 1], [1, 1]], [[1, 1], [2, 1]], [[2, 1], [4, 1]], [[3, 3], [4, 3]]]);
  expect(connect(graph, [0], [3])).toEqual({ level: 1, chains: [{ people: [0, 1, 2, 3], albums: [0, 1, 2] }] });
});

test("a designer connects two people if nobody else does, and strangers stay apart", () => {
  const graph = graphOf([[[0, 1]], [[1, 1]], [[0, 3], [1, 3]], [[2, 1]]]);
  expect(connect(graph, [0], [1])).toEqual({ level: 3, chains: [{ people: [0, 2, 1], albums: [0, 1] }] });
  expect(connect(graph, [0], [3])).toBeNull();
});

test("a producer someone asked for counts, and there can be several ways of the same length", () => {
  const graph = graphOf([[[0, 2], [1, 2]], [[0, 1], [2, 1]], [[1, 1], [2, 1]], [[2, 1]]]);
  const found = connect(graph, [0], [3])!;
  expect(found.level).toBe(1);
  expect(found.chains.map((c) => c.people)).toEqual([[0, 1, 3], [0, 2, 3]]);
});

test("roles count as playing, studio work or design", () => {
  expect(["bass guitar", "background vocals", "performer", "producer", "assistant mix", "mastering", "design/illustration"].map(levelOf)).toEqual([1, 1, 1, 2, 2, 3, 3]);
});

test("a connection names at most three roles, playing and singing first", () => {
  expect(mainRoles(["vocals", "instrument arranger", "composer", "lyricist", "guitar"])).toEqual(["vocals", "guitar", "instrument arranger"]);
  expect(mainRoles(["mastering", "producer"])).toEqual(["producer", "mastering"]);
});

test("colours keep their value on the way through OKLCH, and none is too strong for a screen", () => {
  for (const hex of ["#000000", "#ffffff", "#808080", "#ff0000", "#00ff00", "#0000ff", "#653650", "#f08030"]) {
    const colour = toOklch(hex);
    expect(toHex(colour)).toBe(hex);
    expect(colour.c).toBeLessThanOrEqual(strongest(colour.l, colour.h) + 0.003);
  }
});

test("colours that look alike are close, and a grey has no hue that counts", () => {
  const far = (a: string, b: string) => distance(toOklch(a), toOklch(b));
  expect(far("#d02020", "#d82828")).toBeLessThan(0.03);
  expect(far("#d02020", "#20a040")).toBeGreaterThan(0.2);
  expect(far("#808080", "#818080")).toBeLessThan(0.01);
  expect(distance({ l: 0.5, c: 0.1, h: 359 }, { l: 0.5, c: 0.1, h: 1 })).toBeLessThan(0.01);
});

test("only whole colours are read from an address", () => {
  expect(hexFrom("653650")).toBe("#653650");
  expect(hexFrom("#F08030")).toBe("#f08030");
  for (const wrong of ["red", "12345", "6536501", undefined, ["653650"]]) expect(hexFrom(wrong)).toBeUndefined();
  expect(roughly("#fffe03")).toBe("#ffff00");
});

test("the record of the day changes at midnight in Berlin, in summer and in winter", () => {
  expect(berlinDate(Date.parse("2027-01-01T22:59:59Z"))).toBe("2027-01-01");
  expect(berlinDate(Date.parse("2027-01-01T23:00:00Z"))).toBe("2027-01-02");
  expect(berlinDate(Date.parse("2027-07-01T21:59:59Z"))).toBe("2027-07-01");
  expect(berlinDate(Date.parse("2027-07-01T22:00:00Z"))).toBe("2027-07-02");
  expect(secondsLeft(Date.parse("2027-07-01T21:59:50Z"))).toBe(10);
});

test("records of the day: none twice within a year, no artist twice within a month, never the same decade two days in a row", () => {
  const list = days as unknown as Days;
  const singles = new Set<string>(known.singles);
  const day = (i: number) => new Date(Date.parse(list.start) + i * 86_400_000).toISOString().slice(0, 10);
  const all = Array.from({ length: 3 * 366 }, (_, i) => recordOf(list, day(i)));
  const lastRecord = new Map<string, number>();
  const lastArtist = new Map<string, number>();
  all.forEach(([id, title, artist, year, line, person], i) => {
    const eve = day(i).endsWith("-12-24");
    expect(id in known.albums && !singles.has(id), title).toBe(true);
    expect(list.christmas.some((r) => r[0] === id), day(i)).toBe(eve);
    expect(i - (lastRecord.get(id) ?? -1000), title).toBeGreaterThan(366);
    expect(i - (lastArtist.get(artist) ?? -1000), `${artist}, ${day(i)}`).toBeGreaterThan(31);
    lastRecord.set(id, i);
    lastArtist.set(artist, i);
    const next = all[i + 1];
    if (next && !eve && !day(i + 1).endsWith("-12-24")) expect(Math.floor(next[3] / 10), day(i)).not.toBe(Math.floor(year / 10));
    expect(Boolean(line)).toBe(Boolean(person));
    if (line) expect(partsOf(line).name).not.toBe("");
  });
});

test("a crate fits into a link and comes out the same", () => {
  const album = (n: number, title: string): Favorite => { const id = `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`; return { kind: "album", id, title, cover: id }; };
  const some: Favorite[] = [album(1, "Ágætis byrjun ★"), { kind: "artist", id: album(2, "").id, title: "방탄소년단", cover: album(3, "").id }, { kind: "artist", id: album(4, "").id, title: "No cover" }];
  expect(unpack(pack(some))).toEqual(some);
  // The latest ones, without those that only have an old Spotify ID
  const many = Array.from({ length: 40 }, (_, i) => album(i, `Record ${i}`));
  expect(unpack(pack([...many, { kind: "album", id: "0123456789012345678901", title: "Old" }]))).toEqual(many.slice(-MOST));
  const [long] = unpack(pack([album(1, "🎵".repeat(200))]))!;
  expect([...long!.title]).toHaveLength(60);
  for (const broken of ["", "AQ", "%%%", "zzzz", pack(some).slice(0, -5)]) expect(unpack(broken), broken).toBeNull();
});
