// What the files in this folder have to know together while one page gives way to the next.
// leave.ts starts a trip, arrive.ts ends it, wash.ts and kept.ts look at it.
import type { Box } from "./screen";
import type { Wash } from "./wash";

/** A cover on its way: where it was, and the copy that flies. */
export type Lifted = { id: string; box: Box; copy: HTMLElement };

export type Trip = {
  back: boolean;
  /** Background of the page people leave */
  background: string;
  cover?: Lifted | undefined;
  /** All covers that were in sight */
  seen: Map<string, Lifted>;
};

/** The colour of the next page, on its way since the click. */
export type EarlyWash = { background: string; wash: Wash };

export const state = {
  trip: undefined as Trip | undefined,
  early: undefined as EarlyWash | undefined,
  /** The background the page has now */
  background: "",
  goingBack: false,
};

/** For each address: the cover that people left through, and the colour the page had. */
export const leftThrough = new Map<string, { id: string; box: Box; background: string }>();

/** Ends what still moves. */
export const running: (() => void)[] = [];

export const PATIENCE = 6000; // ms. After this, a page that never came gives the old one back
let timer: ReturnType<typeof setTimeout> | undefined;

export function stopAll() {
  clearTimeout(timer);
  state.early?.wash.end();
  state.early = undefined;
  for (const end of running.splice(0)) end();
}

export function giveUpLater() {
  timer = setTimeout(() => {
    state.trip = undefined;
    stopAll();
  }, PATIENCE);
}
