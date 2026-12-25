/**
 * Stands in for MusicBrainz, ListenBrainz, Wikipedia, the Cover Art Archive and Spotify, so the
 * tests run without them. Everything here is made up. Loaded before the server with `node --import`,
 * it replaces `fetch`. A request to any other address fails, and so does the test run (after.ts).
 */
import { appendFileSync } from "node:fs";
import sharp from "sharp";
import { ALBUMS, ARTIST, BUSY, IDA, LATE, NEIGHBOUR, OLD_ARTIST, PEOPLE, ROWS, UNEXPECTED, WIKIDATA } from "./world.mjs";

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const albumOf = (id) => ALBUMS.find((a) => a.id === id);
const nameOf = (id) => [ARTIST, NEIGHBOUR, { id: IDA, name: PEOPLE.bass[1] }, { id: LATE, name: "Late Covers" }, ...ROWS.map(({ by, count }) => ({ id: by, name: `Row of ${count}` }))].find((a) => a.id === id)?.name;
const artistCredit = (a) => [{ name: nameOf(a.by), joinphrase: "", artist: { id: a.by, name: nameOf(a.by) } }];
const recording = (a, i) => `${a.id.slice(0, -4)}${String(9000 + i)}`;

async function cover(id) {
  if (albumOf(id)?.noCover) return new Response(null, { status: 404 });
  if (albumOf(id)?.slowCover) await new Promise((r) => setTimeout(r, 3000));
  const hue = parseInt(id.slice(-4), 16) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500"><rect width="500" height="500" fill="hsl(${hue} 60% 30%)"/><circle cx="250" cy="250" r="150" fill="hsl(${(hue + 150) % 360} 70% 60%)"/></svg>`;
  return new Response(new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer()), { headers: { "Content-Type": "image/png" } });
}

/** One edition with its credits, as MusicBrainz sends it. */
function edition(a) {
  const person = ([id, name]) => ({ id, name });
  return {
    id: `${a.id.slice(0, -4)}aaaa`, title: a.title, date: a.date, status: "Official",
    "release-group": { id: a.id, title: a.title, "first-release-date": a.date }, "artist-credit": artistCredit(a),
    "label-info": [{ label: { name: "Harbour Records" } }],
    relations: [
      { type: "design/illustration", attributes: [], artist: person(PEOPLE.designer) },
      { type: "producer", attributes: [], artist: person(PEOPLE.producer) },
      { type: "phonographic copyright", attributes: [], artist: person(PEOPLE.lawyer) },
    ],
    media: [{ tracks: a.tracks.map((title, i) => ({
      title, length: 180_000 + i * 20_000,
      recording: { id: recording(a, i), relations: [
        { type: "vocal", attributes: ["lead vocals"], artist: person(PEOPLE.singer) },
        ...(i === 1 ? [{ type: "instrument", attributes: ["bass"], artist: person(PEOPLE.bass) }] : []),
      ] },
    })) }],
  };
}

function musicbrainz(url) {
  const [, , , kind, id] = url.pathname.split("/");
  const query = url.searchParams;
  if (kind === "artist" && id === IDA) return json({ id, name: PEOPLE.bass[1], relations: [
    { type: "instrument", attributes: ["bass"], release_group: { id: ALBUMS[0].id } },
    { type: "producer", attributes: [], release_group: { id: ALBUMS.at(-1).id } },
  ] });
  if (kind === "artist" && id) return id === ARTIST.id ? json({ id, name: ARTIST.name, relations: [{ type: "member of band", direction: "backward", artist: { id: PEOPLE.singer[0] } }] }) : json({}, 404);
  if (kind === "artist") return json({ artists: /lantern/i.test(query.get("query")) ? [{ id: ARTIST.id, name: ARTIST.name, area: { name: "Harbour Town" } }] : [] });
  if (kind === "release-group") return json({ "release-groups": ALBUMS.filter((a) => a.title.toLowerCase().includes((query.get("query") ?? "").toLowerCase()))
    .map((a) => ({ id: a.id, title: a.title, "primary-type": "Album", "first-release-date": a.date, "artist-credit": artistCredit(a) })) });
  if (kind === "release" && query.get("release-group") === BUSY) return json({}, 503);
  if (kind === "release" && query.get("release-group")) return json({ releases: [albumOf(query.get("release-group"))].filter(Boolean).map(edition) });
  if (kind === "release") return json({ releases: [] });
  if (kind === "url") return query.get("resource").endsWith(OLD_ARTIST) ? json({ relations: [{ artist: { id: ARTIST.id } }] }) : json({}, 404);
}

function listenbrainz(url, body) {
  const path = url.pathname.replace("/1/", "");
  const query = url.searchParams;
  if (path === "metadata/artist/") return json(query.get("artist_mbids").split(",").filter((id) => nameOf(id)).map((id) => ({
    artist_mbid: id, name: nameOf(id), type: "Group", area: "Harbour Town", begin_year: 1990,
    rels: id === ARTIST.id ? { wikidata: `https://www.wikidata.org/wiki/${WIKIDATA}` } : {},
    tag: { artist: [{ tag: "dream pop", genre_mbid: "x", count: 3 }] },
    release_group: ALBUMS.filter((a) => a.by === id).map((a) => ({ mbid: a.id, name: a.title, date: a.date, type: "Album", secondary_types: a.live ? ["Live"] : [], artist_credit_name: nameOf(id) })),
  })));
  if (path === "metadata/release_group/") {
    const ids = query.get("release_group_mbids").split(",");
    if (ids.includes(BUSY)) return json({}, 503);
    return json(Object.fromEntries(ids.map(albumOf).filter(Boolean).map((a) => [a.id, {
      release_group: { name: a.title, date: a.date, type: "Album" },
      artist: { name: nameOf(a.by), artists: [{ artist_mbid: a.by, name: nameOf(a.by), join_phrase: "" }] },
      recording: { mediums: [{ tracks: a.tracks.map((name, i) => ({ name, length: 180_000 + i * 20_000, recording_mbid: recording(a, i) })) }] },
    }])));
  }
  if (path === "metadata/recording/") return json({});
  if (path === "popularity/release-group") return json(body.release_group_mbids.map((id) => ({ release_group_mbid: id, total_user_count: albumOf(id)?.plays ?? 0, total_listen_count: albumOf(id)?.plays ?? 0 })));
  if (path === "popularity/artist") return json(body.artist_mbids.map((id) => ({ artist_mbid: id, total_user_count: 500 })));
  if (path.startsWith("popularity/top-recordings-for-artist/")) return json(ALBUMS[0].tracks.map((name, i) => ({ recording_mbid: recording(ALBUMS[0], i), recording_name: name, release_name: ALBUMS[0].title, length: 200_000 })));
}

function labs(url, body) {
  if (url.pathname.startsWith("/similar-artists")) return json([{ artist_mbid: NEIGHBOUR.id, name: NEIGHBOUR.name }]);
  // Spotify has every song but "Fog"
  if (url.pathname.startsWith("/spotify-id-from-metadata")) return json(body.map((s) => ({ spotify_track_ids: s.track_name.startsWith("Fog") ? [] : [spotifyId(s.track_name)] })));
}
const spotifyId = (title) => title.replace(/[^A-Za-z0-9]/g, "").padEnd(22, "0").slice(0, 22);
const titleOf = (id) => ALBUMS.flatMap((a) => a.tracks).find((t) => spotifyId(t) === id);

const SERVICES = {
  "musicbrainz.org": musicbrainz,
  "api.listenbrainz.org": listenbrainz,
  "labs.api.listenbrainz.org": labs,
  "coverartarchive.org": (url) => cover(url.pathname.split("/")[2]),
  "www.wikidata.org": () => json({ entities: { [WIKIDATA]: { sitelinks: { enwiki: { title: ARTIST.name } } } } }),
  "en.wikipedia.org": () => json({ type: "standard", extract: `${ARTIST.name} are a made-up band from Harbour Town ; they were formed in 1990.`, content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Example" } } }),
  "open.spotify.com": (url) => {
    const title = titleOf(new URL(url.searchParams.get("url")).pathname.split("/").pop());
    return title ? json({ title }) : json({}, 404);
  },
};

const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const request = input instanceof Request ? input : undefined;
  const url = new URL(request?.url ?? String(input));
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return real(input, init);
  const body = init?.body ? JSON.parse(init.body) : undefined;
  const answer = await SERVICES[url.hostname]?.(url, body);
  if (answer) return answer;
  appendFileSync(UNEXPECTED, `${url}
`);
  throw new TypeError(`The tests don't allow ${url}`);
};
