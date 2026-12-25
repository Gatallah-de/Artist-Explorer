// Builds src/data/known.json: well-known artists and albums with their Spotify IDs,
// so most old links redirect without asking MusicBrainz.
// Run: node --env-file=.env.local scripts/build-known.mjs   (takes about 40 minutes)
// Answers are kept in .cache/, so an interrupted run picks up where it stopped.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { USER_AGENT as UA } from "../src/lib/site.ts";

const ARTISTS = 300;
const ALBUMS = 600;
const OUT = "src/data/known.json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(".cache", { recursive: true });

let last = 0;
async function mb(path) {
  const file = `.cache/${createHash("md5").update(path).digest("hex")}.json`;
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  for (let attempt = 0; attempt < 12; attempt++) {
    await sleep(Math.max(0, last + 1100 + attempt * 300 - Date.now()));
    last = Date.now();
    const res = await fetch(`https://musicbrainz.org/ws/2/${path}&fmt=json`, { headers: { "User-Agent": UA } }).catch(() => null);
    if (!res || res.status === 503 || res.status === 429) continue;
    const body = res.ok ? await res.json() : null;
    fs.writeFileSync(file, JSON.stringify(body));
    return body;
  }
  console.log("gave up:", path);
  return null;
}

async function lb(path) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`https://api.listenbrainz.org/1/${path}`, {
      headers: { Authorization: `Token ${process.env.LISTENBRAINZ_TOKEN}`, "User-Agent": UA },
    });
    if (res.ok) return res.json();
    await sleep(3000);
  }
  throw new Error(`ListenBrainz ${path}`);
}

async function top(kind, key, total) {
  const rows = [];
  for (let offset = 0; offset < total; offset += 100) {
    rows.push(...(await lb(`stats/sitewide/${kind}?range=all_time&count=100&offset=${offset}`)).payload[key]);
  }
  return rows;
}

const LINK = /open\.spotify\.com\/(artist|album)\/([0-9A-Za-z]{22})/;
const spotifyIds = (relations, kind) =>
  (relations ?? []).map((r) => r.url?.resource?.match(LINK)).filter((m) => m?.[1] === kind).map((m) => m[2]);

const seeds = JSON.parse(fs.readFileSync("src/data/seeds.json", "utf8"));
// Only albums and EPs are added: no singles, and so no guest tracks
const NEVER = /heil hitler/i;
const wanted = (group) => (group?.["primary-type"] === "Album" || group?.["primary-type"] === "EP") && !NEVER.test(group.title);
const before = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { artists: {}, albums: {} };
const artists = {}; // artist MBID: [name, [Spotify IDs]]
const albums = {}; // release group MBID: [title, artist, artist MBID, [Spotify IDs]]
let singles = before.singles ?? []; // those in albums that are neither album nor EP. They keep their links, but "Surprise me" leaves them out
const save = () => fs.writeFileSync(OUT, JSON.stringify({ artists, albums, singles }) + "\n");

const topAlbums = await top("release-groups", "release_groups", ALBUMS);
const topArtists = await top("artists", "artists", ARTISTS);

for (const a of [...seeds.map((s) => ({ artist_mbid: s.id, artist_name: s.name })), ...topArtists]) {
  if (!a.artist_mbid || artists[a.artist_mbid]) continue;
  const data = await mb(`artist/${a.artist_mbid}?inc=url-rels`);
  artists[a.artist_mbid] = [data?.name ?? a.artist_name, spotifyIds(data?.relations, "artist")];
}
save();
console.log("artists", Object.keys(artists).length);

// Every album and EP of the artists on the home page
for (const s of seeds) {
  for (let offset = 0; ; offset += 100) {
    const page = await mb(`release?artist=${s.id}&inc=url-rels+release-groups+artist-credits&limit=100&offset=${offset}`);
    for (const r of page?.releases ?? []) {
      const group = r["release-group"];
      const credit = r["artist-credit"]?.[0]?.artist;
      const ids = spotifyIds(r.relations, "album");
      if (!wanted(group) || !credit || !ids.length) continue;
      const row = (albums[group.id] ??= [group.title, credit.name, credit.id, []]);
      row[3] = [...new Set([...row[3], ...ids])];
    }
    if (offset + 100 >= (page?.["release-count"] ?? 0)) break;
  }
}
save();

for (const g of topAlbums) {
  if (!g.release_group_mbid) continue;
  const page = await mb(`release?release-group=${g.release_group_mbid}&inc=url-rels+release-groups&limit=100`);
  if (!wanted(page?.releases?.[0]?.["release-group"])) continue;
  const ids = (page?.releases ?? []).flatMap((r) => spotifyIds(r.relations, "album"));
  const row = (albums[g.release_group_mbid] ??= [g.release_group_name, g.artist_name, g.artist_mbids?.[0] ?? "", []]);
  row[3] = [...new Set([...row[3], ...ids])];
}
save();

// Keep IDs from earlier runs, such as the ones matched by title for old album links
for (const [id, row] of Object.entries(before.artists)) artists[id] = [artists[id]?.[0] ?? row[0], [...new Set([...(artists[id]?.[1] ?? []), ...row[1]])]];
for (const [id, row] of Object.entries(before.albums)) {
  if (NEVER.test(row[0])) continue;
  const now = albums[id] ?? row;
  albums[id] = [now[0], now[1], now[2], [...new Set([...now[3], ...row[3]])]];
}

const real = new Set();
const all = Object.keys(albums);
for (let i = 0; i < all.length; i += 25) {
  const page = await mb(`release-group?query=rgid:(${all.slice(i, i + 25).join("%20OR%20")})&limit=100`);
  if (!page) throw new Error("MusicBrainz didn't say which ones are singles");
  for (const group of page["release-groups"]) if (wanted(group)) real.add(group.id);
}
singles = all.filter((id) => !real.has(id));
save();
const count = (o, i) => Object.values(o).reduce((n, r) => n + r[i].length, 0);
console.log(`artists ${Object.keys(artists).length} (${count(artists, 1)} Spotify IDs), albums ${Object.keys(albums).length} (${count(albums, 3)} Spotify IDs)`);
