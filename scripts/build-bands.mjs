// Builds src/data/bands.json, for "How are they connected?": who is in which band, which names
// aren't single people, and which albums are compilations or live records.
// Run after build-people: node --env-file=.env.local scripts/build-bands.mjs
// Types come from ListenBrainz in bulk, band members from MusicBrainz, one request per second (about 15 minutes).
// Answers are kept in .cache/, so an interrupted run picks up where it stopped.
import fs from "node:fs";
import { USER_AGENT as UA } from "../src/lib/site.ts";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));
fs.mkdirSync(".cache", { recursive: true });

/** Asks until there is an answer, and keeps what `small` makes of it. */
async function ask(name, url, headers, gap, small) {
  const file = `.cache/bands-${name}.json`;
  if (fs.existsSync(file)) return read(file);
  for (let attempt = 0; attempt < 10; attempt++) {
    await sleep(gap + attempt * 1000);
    const res = await fetch(url, { headers: { "User-Agent": UA, ...headers } }).catch(() => null);
    if (!res?.ok && res?.status !== 404) continue;
    // Now and then a busy server sends a web page instead of data
    const data = res.ok ? await res.json().catch(() => undefined) : null;
    if (data === undefined) continue;
    const found = small(data);
    fs.writeFileSync(file, JSON.stringify(found));
    return found;
  }
  throw new Error(`No answer for ${name}. Run it again to go on from here.`);
}
const lb = (name, ids, inc, small) =>
  ask(name, `https://api.listenbrainz.org/1/metadata/artist/?artist_mbids=${ids.join(",")}&inc=${inc}`, { Authorization: `Token ${process.env.LISTENBRAINZ_TOKEN}` }, 350, small);

const { people, albums } = read("src/data/people.json");
const famous = read("src/data/famous.json");
const known = read("src/data/known.json");

// 1. Who is a person, and who is a band, a choir or an orchestra
const artists = new Map([...famous.artists.map(([id, name]) => [id, name]), ...Object.entries(known.artists).map(([id, [name]]) => [id, name])]);
const type = new Map();
for (const [i, ids] of chunks([...new Set([...artists.keys(), ...Object.keys(people)])], 50).entries())
  for (const [id, t] of await lb(`types-${i}`, ids, "artist", (rows) => rows.map((a) => [a.artist_mbid, a.type ?? ""]))) type.set(id, t);
const notPeople = [...type.keys()].filter((id) => people[id]?.[0].startsWith("[") || (type.get(id) && type.get(id) !== "Person"));
console.log("names", type.size, "not single people", notPeople.length);

// 2. The albums that aren't from famous.json, which has no compilations and live records
const checked = new Set(famous.albums.map((a) => a[0]));
const open = new Set(albums.map((a) => a[0]).filter((id) => !checked.has(id)));
const main = new Set();
const theirs = [...new Set([...open].map((id) => known.albums[id]?.[2]).filter(Boolean))];
for (const [i, ids] of chunks(theirs, 10).entries())
  for (const id of await lb(`albums-${i}`, ids, "release_group", (rows) => rows.flatMap((a) => a.release_group ?? [])
    .filter((g) => (g.type === "Album" || g.type === "EP" || g.type === "Single") && (g.secondary_types ?? []).every((t) => t === "Soundtrack" || t === "Mixtape/Street")).map((g) => g.mbid))) main.add(id);
const leaveOut = [...open].filter((id) => !main.has(id));
console.log("albums to check", open.size, "left out", leaveOut.length);

// 3. Who is in the bands. Only members who are in people.json can be connected
const groups = [...artists].filter(([id]) => type.get(id) === "Group");
const bands = {};
for (const [n, [id, name]] of groups.entries()) {
  const members = await ask(`members-${id}`, `https://musicbrainz.org/ws/2/artist/${id}?inc=artist-rels&fmt=json`, {}, 1100, (a) =>
    [...new Set((a?.relations ?? []).filter((r) => r.type === "member of band" && r.direction === "backward").map((r) => r.artist.id))]);
  const here = members.filter((m) => people[m] && !notPeople.includes(m));
  if (here.length) bands[id] = [name, here];
  if (n % 100 === 99) console.log(n + 1, "of", groups.length, "bands");
}
fs.writeFileSync("src/data/bands.json", JSON.stringify({ bands, notPeople, leaveOut }) + "\n");
console.log("bands", Object.keys(bands).length, "of", groups.length, `${fs.statSync("src/data/bands.json").size >> 10} KB`);
