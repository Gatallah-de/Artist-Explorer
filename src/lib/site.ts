// The address of the site, and how it introduces itself to other services.
// Used by the server files that ask other services, and for links to the site.

/** The main address. Change it here (and in the README). */
const LIVE = "https://back-cover.vercel.app";

/** Public address of the site, without a trailing slash. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? LIVE : "http://localhost:3000")
).replace(/\/$/, "");

/** MusicBrainz and Wikimedia ask apps to say who they are and how to reach them. */
export const USER_AGENT = `BackCover/1.0 (${LIVE})`;
