# Back Cover

Formerly Artist Explorer.

Look up an artist or album and see who played on it: https://back-cover.vercel.app

An album page lists the tracks and everyone in the credits, from the singer to the person who designed the cover. Click a name to see their other albums. An artist page shows the albums, the most played songs and similar artists. Album and artist pages take their colours from the covers.

Under [Explore](https://back-cover.vercel.app/explore) you can:

- pick two people or bands and see which albums connect them: who played on the first record, met someone there, and so on
- [search by colour](https://back-cover.vercel.app/explore/colour): pick any colour and see the covers that have the most of it
- [travel through the years](https://back-cover.vercel.app/explore/years) and see the most played records of each year since 1960

These pages only use the lists stored with the site, so they answer right away, but they don't know everything.

Many songs can be played with Spotify's own player. It loads only after you press play. You can save favourites without an account; they stay in your browser.

![Home page with the album Heaven or Las Vegas and a row of narrow covers](docs/home.jpg)
![Artist page of David Bowie](docs/artist.jpg)
![Tracks and credits of The Dark Side of the Moon](docs/album.jpg)

## Where the data comes from

| What | From |
|---|---|
| Artists, albums and credits | [MusicBrainz](https://musicbrainz.org) |
| Tracks, play counts and similar artists | [ListenBrainz](https://listenbrainz.org) |
| Covers | [Cover Art Archive](https://coverartarchive.org) |
| Texts about artists | [Wikipedia](https://www.wikipedia.org) |
| Songs to play | Spotify's embedded player |

There is no database. The server asks these services when someone opens a page and keeps the answers for up to a month. MusicBrainz allows one request per second, so a page nobody has opened before can take a few seconds. After 8 seconds at most, it shows what it has and a "Try again" button.

Well-known artists and albums are also stored in `src/data`. That makes the search quick and keeps old links with Spotify IDs working. The scripts that build these files are in `scripts`.

It is built with Next.js, React and TypeScript, and runs on Vercel.

## Start it

You need Node.js 22.

```
git clone https://github.com/Gatallah-de/back-cover.git
cd back-cover
npm install
npm run dev
```

Then open http://localhost:3000.

It works without any keys, except for the "Most played songs" on artist pages. For those, get a free token from [ListenBrainz](https://listenbrainz.org/settings/), copy `.env.example` to `.env.local` and put the token there.

## Test it

```
npm run lint
npm run type-check
npm run build
npx playwright install chromium webkit
npm test
```

The tests open the finished site in a desktop and a phone-sized browser. They use made-up artists and never call the real music services. GitHub runs the same steps for every pull request.

## What I'd still improve

- First visits to lesser-known albums are slow.
- Credits are only as complete as MusicBrainz. Some albums have none.
- People whose other albums are little known sometimes have no link.
- The tests run almost only in Chromium: one in Safari's engine, none in Firefox.

## How it was made

The first version is from 2025. I reworked it in December 2026 with Claude Code, which wrote most of the new code and the tests. I decided what it should do and how it should look, and checked the results.

## Licence

The code is under the [MIT licence](LICENSE). That doesn't cover the album covers, including those in the pictures above, the texts or the music data, including `src/data`. They belong to their owners and have their own terms.
