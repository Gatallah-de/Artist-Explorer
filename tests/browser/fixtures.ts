// What every browser test starts with: no request leaves the computer, and Spotify is made up.
// Used by all tests in this folder.
import { test as base, expect } from "@playwright/test";

/** What Spotify's script does, as far as the site uses it. `window.spotify` lets a test end the song. */
const FAKE_SPOTIFY = `
  window.onSpotifyIframeApiReady({
    createController(el, options, done) {
      const frame = document.createElement("iframe");
      frame.dataset.theme = options.theme;
      el.replaceWith(frame);
      const on = {};
      const tell = (isPaused, position) => on.playback_update?.({ data: { isPaused, position, duration: 30000 } });
      let paused = true;
      window.spotify = { end: () => tell(false, 30000) };
      done({
        addListener: (name, run) => { on[name] = run; },
        loadUri: () => setTimeout(() => on.ready?.()),
        play: () => { paused = false; tell(false, 1000); },
        playFromStart: () => { paused = false; tell(false, 0); },
        pause: () => { paused = true; tell(true, 1000); },
        togglePlay: () => { paused = !paused; tell(paused, 1000); },
        destroy: () => frame.remove(),
      });
      setTimeout(() => on.ready?.());
    },
  });
`;

/** A page that may only talk to our own server. Script errors and requests to anyone else fail the test. */
export const test = base.extend<{ outside: string[] }>({
  outside: [async ({ page, baseURL }, use) => {
    const outside: string[] = [];
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    await page.route((url) => /^https?:/.test(url.protocol) && url.origin !== baseURL, (route) => {
      const url = route.request().url();
      outside.push(url);
      if (url === "https://open.spotify.com/embed/iframe-api/v1") return route.fulfill({ contentType: "text/javascript", body: FAKE_SPOTIFY });
      problems.push(`Request to ${url}`);
      return route.abort();
    });
    await use(outside);
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };
