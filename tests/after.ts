// Checks at the end that the tests asked no real service.
// Called by Playwright, see playwright.config.ts.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { UNEXPECTED } from "./world.mjs";

/** Fails the run if the server asked a real service. */
export default function after() {
  if (!existsSync(UNEXPECTED)) return;
  const list = readFileSync(UNEXPECTED, "utf8");
  rmSync(UNEXPECTED);
  throw new Error(`The server tried to reach:
${list}`);
}
