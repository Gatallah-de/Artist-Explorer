// Builds src/data/people.json: who is credited on at least two well-known albums, and as what.
// It decides which names in the credits are links, and fills a person's page before MusicBrainz answers.
// Run after build-known and build-famous: node --env-file=.env.local scripts/build-people.mjs
// Musicians and singers come from ListenBrainz in bulk (a few minutes). Everyone else, like producers,
// comes from MusicBrainz for the albums in known.json, one request per second (about an hour).
// Answers are kept in .cache/, so an interrupted run picks up where it stopped. --quick skips MusicBrainz.
import fs from "node:fs";
import { createHash } from "node:crypto";

const UA = "ArtistExplorer/1.0 (https://artist-explorer-gules.vercel.app)";
const OUT = "src/data/people.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const fileFor = (key) => `.cache/people-${createHash("md5").update(key).digest("hex")}.json`;
fs.mkdirSync(".cache", { recursive: true });

async function lb(path, body) {
  const file = fileFor(path + JSON.stringify(body ?? ""));
  if (fs.existsSync(file)) return read(file);
  let problem = "";
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`https://api.listenbrainz.org/1/${path}`, {
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      headers: { "Content-Type": "application/json", Authorization: `Token ${process.env.LISTENBRAINZ_TOKEN}`, "User-Agent": UA },
    }).catch(() => null);
    if (res?.ok) {
      if (Number(res.headers.get("x-ratelimit-remaining")) < 3) await sleep(1000 * (Number(res.headers.get("x-ratelimit-reset-in")) || 5));
      const data = await res.json();
      return { data, keep: (small) => { fs.writeFileSync(file, JSON.stringify(small)); return small; } };
    }
    problem = res ? `${res.status} ${(await res.text()).slice(0, 120)}` : "no answer";
    await sleep(4000);
  }
  throw new Error(`ListenBrainz ${path.slice(0, 60)}: ${problem}`);
}

let last = 0;
async function credits(id) {
  const file = fileFor(`credits ${id}`);
  if (fs.existsSync(file)) return read(file);
  const path = `release?release-group=${id}&status=official&limit=12&inc=recordings+artist-rels+recording-level-rels+work-rels+work-level-rels&fmt=json`;
  for (let attempt = 0; attempt < 12; attempt++) {
    await sleep(Math.max(0, last + 1100 + attempt * 300 - Date.now()));
    last = Date.now();
    const res = await fetch(`https://musicbrainz.org/ws/2/${path}`, { headers: { "User-Agent": UA } }).catch(() => null);
    if (!res || res.status === 503 || res.status === 429) continue;
    const found = res.ok ? fromReleases((await res.json()).releases ?? []) : [];
    fs.writeFileSync(file, JSON.stringify(found));
    return found;
  }
  console.log("gave up:", id);
  return [];
}

// Same rules as NOT_A_CREDIT and roleNames in src/server/music.ts, which also turns these names into plain ones
const SKIP = /copyright|licens|publish|legal|booking|distributed|manufactured|pressed|tribute|dedicat|named after|commissioned|previous attribution|rights society|samples/;
const EXTRA = new Set(["guest", "additional", "solo", "minor", "co", "executive", "associate", "assistant"]);
function roles(rel) {
  const all = rel.attributes ?? [];
  if (rel.type === "instrument" || rel.type === "vocal") {
    const named = all.filter((a) => !EXTRA.has(a));
    return named.length ? named : [rel.type];
  }
  return [`${all.filter((a) => a === "executive" || a === "assistant" || a === "co").join(" ")} ${rel.type}`.trim()];
}

function fromReleases(releases) {
  const rows = new Map();
  const add = (rel) => {
    if (!rel.artist || SKIP.test(rel.type)) return;
    for (const role of roles(rel)) rows.set(`${rel.artist.id} ${role}`, [rel.artist.id, rel.artist.name, role]);
  };
  for (const r of releases) {
    (r.relations ?? []).forEach(add);
    for (const t of (r.media ?? []).flatMap((m) => m.tracks ?? [])) {
      for (const rel of t.recording?.relations ?? []) {
        add(rel);
        (rel.work?.relations ?? []).forEach(add);
      }
    }
  }
  return [...rows.values()];
}

const known = read("src/data/known.json").albums;
const famous = read("src/data/famous.json").albums;
const albums = new Map(famous.map(([id, title, by, year]) => [id, [id, title, by, year || 0]]));
const people = new Map(); // MBID: { name, on: Map(album: Set(role)) }
const add = (album, id, name, role) => {
  if (!people.has(id)) people.set(id, { name, on: new Map() });
  const { on } = people.get(id);
  if (!on.has(album)) on.set(album, new Set());
  on.get(album).add(role);
};

// 1. The songs of every album, with its year
const all = [...new Set([...famous.map((a) => a[0]), ...Object.keys(known)])];
const songs = new Map();
for (let i = 0; i < all.length; i += 50) {
  const got = await lb(`metadata/release_group/?inc=${encodeURIComponent("artist release recording")}&release_group_mbids=${all.slice(i, i + 50).join(",")}`);
  const rows = got.keep ? got.keep(Object.entries(got.data).map(([id, g]) => [id, g.release_group?.name, g.artist?.name, Number((g.release_group?.date ?? "0").slice(0, 4)), g.release_group?.type,
    (g.recording?.mediums ?? []).flatMap((m) => (m.tracks ?? []).map((t) => t.recording_mbid))])) : got;
  for (const [id, title, by, year, , list] of rows) {
    if (!albums.has(id) && title) albums.set(id, [id, title, by ?? "", year || 0]);
    for (const s of list) (songs.get(s) ?? songs.set(s, new Set()).get(s)).add(id);
  }
}
console.log("albums", albums.size, "songs", songs.size);

// 2. Who plays and sings on them
const ids = [...songs.keys()];
for (let i = 0; i < ids.length; i += 1000) {
  const got = await lb("metadata/recording/", { recording_mbids: ids.slice(i, i + 1000), inc: "artist" });
  const rows = got.keep ? got.keep(Object.entries(got.data).flatMap(([id, r]) => (r.recording?.rels ?? []).map((x) => [id, x.artist_mbid, x.artist_name, x.instrument || x.type]))) : got;
  for (const [song, id, name, role] of rows) for (const album of songs.get(song) ?? []) add(album, id, name, role);
}
console.log("musicians and singers", people.size);

// 3. Everyone else, for the albums people open most
if (!process.argv.includes("--quick")) {
  let n = 0;
  for (const album of Object.keys(known)) {
    if (albums.has(album)) for (const [id, name, role] of await credits(album)) add(album, id, name, role);
    if (++n % 100 === 0) console.log(n, "of", Object.keys(known).length);
  }
}

// Only people with two albums or more
const kept = [...people].filter(([, p]) => p.on.size > 1);
const used = [...albums.values()].filter((a) => kept.some(([, p]) => p.on.has(a[0])));
const at = new Map(used.map((a, i) => [a[0], i]));
const names = [...new Set(kept.flatMap(([, p]) => [...p.on.values()].flatMap((r) => [...r])))];
const roleAt = new Map(names.map((r, i) => [r, i]));
// "3:0.5,17:2": album 3 with roles 0 and 5, album 17 with role 2
const rows = kept.map(([id, p]) => [id, [p.name, [...p.on].map(([a, r]) => [at.get(a), [...r].map((x) => roleAt.get(x))]).sort((x, y) => x[0] - y[0]).map(([a, r]) => `${a}:${r.join(".")}`).join(",")]]);
fs.writeFileSync(OUT, JSON.stringify({ roles: names, albums: used, people: Object.fromEntries(rows) }) + "\n");
console.log("people with two or more albums", kept.length, "albums", used.length, "roles", names.length, `${fs.statSync(OUT).size >> 10} KB`);
