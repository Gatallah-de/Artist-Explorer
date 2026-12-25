// Builds src/data/colours.json: the main colours of the covers in seeds.json, known.json and famous.json,
// so these pages have their colours before anything has loaded. Only the server reads the file.
// Goes on where it stopped. Three requests at a time. Ctrl+C stops it and saves.
// Covers the archive doesn't have are listed in .cache/no-cover.json and not asked for again.
// Run: node scripts/build-colours.mjs   (Node 22.18 or newer, an hour or more from scratch)
import fs from "node:fs";
import { extract } from "../src/lib/extract.ts";
import { USER_AGENT } from "../src/lib/site.ts";

const read = (file, none) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : none);
// Written beside it first, so stopping halfway never leaves a broken file
const write = (file, data) => {
  fs.writeFileSync(`${file}.new`, JSON.stringify(data) + "\n");
  fs.renameSync(`${file}.new`, file);
};
const OUT = "src/data/colours.json";
const NONE = ".cache/no-cover.json";
fs.mkdirSync(".cache", { recursive: true });
const colours = read(OUT, {});
const none = new Set(read(NONE, []));
const save = () => { write(OUT, colours); write(NONE, [...none]); };

const data = (name) => read(`src/data/${name}.json`);
const all = [...new Set([...data("seeds").map((s) => s.cover), ...Object.keys(data("known").albums), ...data("famous").albums.map((a) => a[0])])];
const ids = all.filter((id) => !(id in colours) && !none.has(id));
const total = all.length;
const before = total - ids.length;
const todo = ids.length;
const start = Date.now();
let done = 0;
let failed = 0;
let inARow = 0;
let offline = false;

function show() {
  const minutes = done ? Math.ceil(((Date.now() - start) / done) * (todo - done) / 60000) : 0;
  const left = !done ? "" : minutes >= 60 ? `, about ${Math.floor(minutes / 60)} h ${minutes % 60} min left` : `, about ${minutes} min left`;
  process.stdout.write(`\r${before + done} of ${total} (${Math.floor(((before + done) / total) * 100)}%)${left}${failed ? `, ${failed} failed` : ""}`.padEnd(78));
}
process.on("SIGINT", () => {
  save();
  console.log("\n\nSTOPPED. Everything is saved. Run the same command again to go on.");
  process.exit(0);
});

async function worker() {
  for (let id = ids.shift(); id && !offline; id = ids.shift()) {
    let good = false;
    for (let attempt = 0; attempt < 4 && !good && !offline; attempt++) {
      const res = await fetch(`https://coverartarchive.org/release-group/${id}/front-250`, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (res?.status === 404) { none.add(id); good = true; break; }
      const palette = res?.ok ? await res.arrayBuffer().then((b) => extract(Buffer.from(b))).catch(() => null) : null;
      if (palette) { colours[id] = palette; good = true; break; }
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
    if (good) inARow = 0;
    else { failed++; if (++inARow >= 15) offline = true; }
    if (++done % 20 === 0) save();
    show();
  }
}
console.log(`Collecting cover colours: ${todo} to go. Ctrl+C stops it, nothing gets lost.\n`);
show();
await Promise.all([worker(), worker(), worker()]);
save();
if (offline) console.log("\n\nSTOPPED: the cover archive or your internet connection doesn't answer. Everything is saved.\nRun the same command again later.");
else if (failed) console.log(`\n\nALMOST FINISHED: ${failed} covers didn't load. Run the same command once more for those.`);
else console.log(`\n\nFINISHED. ${Object.keys(colours).length} covers have their colours, ${none.size} have no cover in the archive.\nThe file: ${OUT}`);
