// Builds src/data/days.json: the records of the day, one after another from START on, and the Christmas records.
// Only albums and EPs whose cover is stored (known.json). The lines about people are in day-lines.txt.
// Days that are already in the file keep their record, new ones are added at the end.
// Run: node scripts/build-days.mjs        (--list 60 also prints the first 60 days)
import fs from "node:fs";

const START = "2026-12-26";
const FIRST = "Random Access Memories";
const COUNT = 400; // more than a year, so nothing comes twice within one
const SPARE = 25; // so that something still fits on the last days
const APART = 31; // days until an artist, or the person or album in a line, may come again
const PER_ARTIST = 6;
const DAY = 24 * 60 * 60 * 1000;
const FILE = "src/data/days.json";

const data = (name) => JSON.parse(fs.readFileSync(`src/data/${name}.json`, "utf8"));
const [known, famous, colours, people, bands] = ["known", "famous", "colours", "people", "bands"].map(data);
const plain = (s) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}?+÷×]+/gu, " ").trim();
const fail = (text) => { console.error(text); process.exitCode = 1; };

const NOT = /\b(live|unplugged|remix(es|ed)?|demos?|hits|best of|anthology|collection|b-sides|rarities|sessions|instrumentals?|outtakes|karaoke|singles|soundtrack|score|deluxe)\b/i;
const CHRISTMAS = /christmas|xmas|holiday|santa|no[eë]l\b|snow|sleigh|carols|navidad/i;
const LEAVE_OUT = [
  // The year in our data is that of a demo or an early copy
  "The Bends", "Madvillainy", "Vampire Weekend", "Silent Alarm", "First Impressions of Earth", "Electric Guitarland", "Toy",
  // Unreadable as a large title
  "?", "✝"];
const SEASON = ["Songs for Christmas", "Silver & Gold"]; // take turns on Christmas Eve

const singles = new Set(known.singles);
const leaveOut = new Set(bands.leaveOut);
const seeds = new Set(data("seeds").map((s) => s.cover)); // these are on the home page anyway
const ready = ([id, , , year]) => id in known.albums && colours[id]?.length && !singles.has(id) && year;
const album = ([id, title, artist, year]) => ({ id, title: title.replace(/^\[(.+)\]$/, "$1"), artist, year });

// Who plays or sings on what
const PLAYS = /vocal|guitar|bass|drum|piano|keyboard|synthesizer|organ|saxophone|violin|cello|harmonica|accordion|trumpet|percussion|theremin|recorder|flute|mandolin|membranophone/;
const NOT_PLAYED = /arranger|engineer|programming/;
const at = (title, by = "") => people.albums.flatMap((a, i) => (plain(a[1]) === plain(title) && plain(a[2]).startsWith(plain(by)) ? [i] : []));
const byName = new Map();
for (const [id, [name, work]] of Object.entries(people.people)) {
  const on = new Set(work.split(",").flatMap((w) => {
    const [i, roles] = w.split(":");
    return roles.split(".").some((r) => PLAYS.test(people.roles[r]) && !NOT_PLAYED.test(people.roles[r])) ? [Number(i)] : [];
  }));
  byName.set(plain(name), [...(byName.get(plain(name)) ?? []), { id, on }]);
}

const lines = new Map(); // album: its line
for (const row of fs.readFileSync("scripts/day-lines.txt", "utf8").split("\n")) {
  if (!row.trim() || row.startsWith("#")) continue;
  const [title, by, text] = row.split(" | ");
  const [, name, inCredits] = /\[([^\]=]+)(?:=([^\]]+))?\]/.exec(text);
  const here = at(title, by);
  const person = (byName.get(plain(inCredits ?? name)) ?? []).find((p) => here.some((i) => p.on.has(i)));
  if (!person) { fail(`${name} doesn't play or sing on ${title}`); continue; }
  const others = [...text.matchAll(/“([^”]+)”/g)].map((m) => m[1]);
  const wrong = others.find((other) => !at(other).some((i) => person.on.has(i)));
  if (wrong) { fail(`${name} doesn't play or sing on ${wrong} (${title})`); continue; }
  for (const i of here) if (person.on.has(i)) lines.set(people.albums[i][0], { person: person.id, others: others.map(plain), text: text.replace(/=[^\]]+\]/, "]") });
}

const perArtist = {};
const pool = famous.albums.filter((a) => ready(a) && !leaveOut.has(a[0]) && !seeds.has(a[0]) && !NOT.test(a[1]) && !CHRISTMAS.test(a[1]) && !LEAVE_OUT.includes(a[1]))
  .map((a, i) => ({ ...album(a), heard: i, line: lines.get(a[0]) }))
  .sort((a, b) => Boolean(b.line) - Boolean(a.line) || a.heard - b.heard)
  .filter((a) => (perArtist[a.artist] = (perArtist[a.artist] ?? 0) + 1) <= PER_ARTIST)
  .slice(0, COUNT + SPARE);

/** Everyone the album is by, so “Jay-Z & Kanye West” counts for both */
const namesOf = ({ title, artist, line }) => [plain(title), ...artist.split(/ & | \+ | \/ |, (?!the\b)/i).map(plain), ...(line ? [line.person, ...line.others] : [])];
const decade = (a) => Math.floor(a.year / 10);
const date = (i) => new Date(Date.parse(START) + i * DAY);
/** Sufjan Stevens has Christmas Eve, so nothing else by them around it, this time or the next times around the list */
const nearEve = (i) => [0, 1, 2, 3].some((round) => {
  const day = date(i + round * COUNT);
  return [-1, 0].some((y) => Math.abs(day - Date.UTC(day.getUTCFullYear() + y, 11, 24)) <= APART * DAY);
});

/** Always the same order for the same list */
let seed = 20261226;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

const old = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")).albums : [];
const byId = new Map(pool.map((a) => [a.id, a]));
const order = old.flatMap(([id]) => byId.get(id) ?? []);
if (!order.length) order.push(pool.find((a) => a.title === FIRST));
const left = new Set(pool.filter((a) => !order.includes(a)));

function fits(a, i) {
  if (decade(a) === (order[i - 1] && decade(order[i - 1])) || (a.artist === "Sufjan Stevens" && nearEve(i))) return false;
  const near = new Set();
  for (let d = 1; d <= APART; d++) {
    // The list starts again after its end
    for (const other of [order[i - d], i + d >= COUNT ? order[i + d - COUNT] : undefined]) if (other) namesOf(other).forEach((n) => near.add(n));
  }
  return (i < COUNT - 1 || decade(a) !== decade(order[0])) && !namesOf(a).some((n) => near.has(n));
}

while (order.length < COUNT) {
  const i = order.length;
  const fitting = [...left].filter((a) => fits(a, i));
  if (!fitting.length) { fail(`Nothing fits on day ${i + 1}, ${left.size} left`); break; }
  // Decades and artists with many records left come first, or they would pile up at the end. The start gets more of the lines.
  const count = (key, a) => [...left].filter((b) => key(b) === key(a)).length;
  const score = (a) => random() + (2 * count(decade, a)) / left.size + 0.15 * count((b) => b.artist, a) + (a.line ? (i < 60 ? 0.6 : 0.3) : 0) + (i < 60 && a.heard < 250 ? 0.4 : 0);
  const best = fitting.map((a) => [a, score(a)]).sort((a, b) => b[1] - a[1])[0][0];
  order.push(best);
  left.delete(best);
}

const row = ({ id, title, artist, year, line }) => [id, title, artist, year, ...(line ? [line.text, line.person] : [])];
const christmas = famous.albums.concat(people.albums).filter((a, i, all) => SEASON.includes(a[1]) && a[2] === "Sufjan Stevens" && ready(a) && all.findIndex((b) => b[0] === a[0]) === i).map(album);
if (christmas.length !== SEASON.length) fail(`Christmas records found: ${christmas.map((a) => a.title)}`);
const list = (rows) => rows.map((r) => JSON.stringify(r)).join(",\n");
if (!process.exitCode) fs.writeFileSync(FILE, `{"start":"${START}","albums":[\n${list(order.map(row))}\n],"christmas":[\n${list(christmas.map(row))}\n]}\n`);
console.log(`${order.length} days, ${order.filter((a) => a.line).length} with a line, ${lines.size} lines`);

const show = process.argv.indexOf("--list");
if (show > 0) for (const [i, a] of order.slice(0, Number(process.argv[show + 1])).entries()) console.log(`${date(i).toISOString().slice(0, 10)}  ${a.title}, ${a.artist}, ${a.year}${a.line ? `\n            ${a.line.text}` : ""}`);
