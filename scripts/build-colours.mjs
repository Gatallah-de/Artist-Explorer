// Builds src/data/colours.json: the main colours of the covers in known.json,
// so these pages have their colours before anything has loaded. Keeps what is already there.
// Run: node scripts/build-colours.mjs   (Node 22.18 or newer, about 10 minutes)
import fs from "node:fs";
import { extract } from "../src/lib/extract.ts";

const UA = "ArtistExplorer/1.0 (https://artist-explorer-gules.vercel.app)";
const OUT = "src/data/colours.json";
const colours = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
const save = () => fs.writeFileSync(OUT, JSON.stringify(colours) + "\n");
const seeds = JSON.parse(fs.readFileSync("src/data/seeds.json", "utf8")).map((s) => s.cover);
const ids = [...new Set([...seeds, ...Object.keys(JSON.parse(fs.readFileSync("src/data/known.json", "utf8")).albums)])].filter((id) => !(id in colours));

let missing = 0;
let done = 0;
async function worker() {
  for (let id = ids.shift(); id; id = ids.shift()) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(`https://coverartarchive.org/release-group/${id}/front-250`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (res?.status === 404) { missing++; break; }
      const palette = res?.ok ? await res.arrayBuffer().then((b) => extract(Buffer.from(b))).catch(() => null) : null;
      if (palette) { colours[id] = palette; break; }
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
    if (++done % 100 === 0) save();
  }
}
await Promise.all([worker(), worker(), worker()]);
save();
console.log("covers with colours", Object.keys(colours).length, "no cover", missing);
