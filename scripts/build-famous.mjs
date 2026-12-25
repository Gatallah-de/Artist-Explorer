// Builds src/data/famous.json: the most played artists and their albums, with listener counts.
// The search uses it for instant suggestions and for albums with very common names.
// Run: node --env-file=.env.local scripts/build-famous.mjs   (a few minutes, ListenBrainz only)
import fs from "node:fs";

const UA = "ArtistExplorer/1.0 (https://artist-explorer-gules.vercel.app)";
const ALBUMS = 8000;
const SKIP = new Set(["Compilation", "Live", "Remix", "Demo", "DJ-mix", "Interview", "Audiobook", "Audio drama", "Spokenword", "Field recording"]);

async function lb(path, body) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`https://api.listenbrainz.org/1/${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Token ${process.env.LISTENBRAINZ_TOKEN}`, "User-Agent": UA, "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }).catch(() => null);
    if (res?.ok) {
      if (Number(res.headers.get("x-ratelimit-remaining") ?? 9) < 2) await new Promise((r) => setTimeout(r, 1000 * (Number(res.headers.get("x-ratelimit-reset-in")) || 5)));
      return res.json();
    }
    await new Promise((r) => setTimeout(r, 1000 * (Number(res?.headers.get("x-ratelimit-reset-in")) || 5)));
  }
  throw new Error(`ListenBrainz: ${path}`);
}

const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

const ids = new Set(JSON.parse(fs.readFileSync("src/data/seeds.json", "utf8")).map((s) => s.id));
for (let offset = 0; offset < 1000; offset += 100) {
  const { payload } = await lb(`stats/sitewide/artists?range=all_time&count=100&offset=${offset}`);
  for (const a of payload.artists) if (a.artist_mbid) ids.add(a.artist_mbid);
}

const names = new Map();
const albums = new Map(); // id: [title, artist, year]
for (const part of chunks([...ids], 10)) {
  for (const a of await lb(`metadata/artist/?artist_mbids=${part.join(",")}&inc=release_group`)) {
    if (a.name === "Various Artists") continue;
    names.set(a.artist_mbid, a.name);
    for (const g of a.release_group ?? []) {
      if ((g.type !== "Album" && g.type !== "EP") || (g.secondary_types ?? []).some((t) => SKIP.has(t))) continue;
      albums.set(g.mbid, [g.name, g.artist_credit_name, Number(String(g.date ?? "").slice(0, 4)) || 0]);
    }
  }
}

const count = async (path, key, list) => {
  const out = new Map();
  for (const part of chunks(list, 500)) for (const r of await lb(`popularity/${path}`, { [`${key}s`]: part })) out.set(r[key], r.total_user_count ?? 0);
  return out;
};
const fans = await count("artist", "artist_mbid", [...names.keys()]);
const people = await count("release-group", "release_group_mbid", [...albums.keys()]);

const out = {
  artists: [...names].map(([id, name]) => [id, name, fans.get(id) ?? 0]).sort((a, b) => b[2] - a[2]),
  albums: [...albums].map(([id, row]) => [id, ...row, people.get(id) ?? 0]).sort((a, b) => b[4] - a[4]).slice(0, ALBUMS),
};
fs.writeFileSync("src/data/famous.json", JSON.stringify(out) + "\n");
console.log("artists", out.artists.length, "albums", out.albums.length, "of", albums.size, "least listeners", out.albums.at(-1));
console.log(out.albums.find((a) => a[1] === "Blue" && a[2] === "Joni Mitchell"));
