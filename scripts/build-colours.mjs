// Builds src/data/colours.json: the main colours of the covers in known.json and famous.json,
// so these pages have their colours before anything has loaded. Only the server reads the file.
// Keeps what is already there, so it goes on where it stopped. Three requests at a time.
// Run: node scripts/build-colours.mjs   (Node 22.18 or newer, an hour or more from scratch)
import fs from "node:fs";
import { extract } from "../src/lib/extract.ts";
import { USER_AGENT as UA } from "../src/lib/site.ts";

const OUT = "src/data/colours.json";
const colours = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : {};
// Written beside it first, so stopping halfway never leaves a broken file
const save = () => {
  fs.writeFileSync(`${OUT}.new`, JSON.stringify(colours) + "\n");
  fs.renameSync(`${OUT}.new`, OUT);
};
const read = (name) => JSON.parse(fs.readFileSync(`src/data/${name}.json`, "utf8"));
const all = [...read("seeds").map((s) => s.cover), ...Object.keys(read("known").albums), ...read("famous").albums.map((a) => a[0])];
const ids = [...new Set(all)].filter((id) => !(id in colours));
console.log("covers to read", ids.length);

let missing = 0;
let failed = 0;
let done = 0;
async function worker() {
  for (let id = ids.shift(); id; id = ids.shift()) {
    for (let attempt = 0; ; attempt++) {
      if (attempt === 4) { failed++; break; }
      const res = await fetch(`https://coverartarchive.org/release-group/${id}/front-250`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (res?.status === 404) { missing++; break; }
      const palette = res?.ok ? await res.arrayBuffer().then((b) => extract(Buffer.from(b))).catch(() => null) : null;
      if (palette) { colours[id] = palette; break; }
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
    if (++done % 50 === 0) {
      save();
      console.log("done", done, "no cover", missing, "failed", failed);
    }
  }
}
await Promise.all([worker(), worker(), worker()]);
save();
console.log("covers with colours", Object.keys(colours).length, "no cover", missing, "failed", failed);
