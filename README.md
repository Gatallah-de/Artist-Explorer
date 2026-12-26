# Back Cover

Formerly Artist Explorer.

Look up an artist or album and see who played on it: https://back-cover.vercel.app

An album page lists the tracks and everyone in the credits, from the singer to the person who designed the cover. Click a name to see their other albums. An artist page shows the albums, the most played songs and similar artists. Album and artist pages take their colours from the covers.

The home page opens with the record of the day. It is the same for everyone and changes at midnight in Berlin. If there is something to tell about someone who played or sang on it, there is a line about them.

Under [Explore](https://back-cover.vercel.app/explore) you can:

- pick two people or bands and see which albums connect them: who played on the first record, met someone there, and so on
- [search by colour](https://back-cover.vercel.app/explore/colour): pick any colour and see the covers that have the most of it
- [travel through the years](https://back-cover.vercel.app/explore/years) and see the most played records of each year since 1960

These pages only use the lists stored with the site, so they answer right away, but they don't know everything.

Many songs can be played with Spotify's own player. It loads only after you press play. You can save favourites without an account; they stay in your browser. Up to 30 of them fit into a link you can share. The list is in the part after the `#`, which browsers never send to a server. You can also download them as a picture.

![Home page with the record of the day and a row of stripes](docs/home.jpg)
![Search by colour: a field of colours and the stripes of the closest records](docs/colour.jpg)
![Tracks and credits of The Dark Side of the Moon](docs/album.jpg)

The covers are left out in these pictures.

## For your own programs

Two addresses answer with JSON, for example for a bot:

- `https://back-cover.vercel.app/api/record-of-the-day`: the record of the day
- `https://back-cover.vercel.app/api/random`: any record from the same list of 400

```json
{
  "date": "2026-12-26",
  "title": "Random Access Memories",
  "artist": "Daft Punk",
  "year": 2013,
  "colour": "#000000",
  "cover": "https://back-cover.vercel.app/cover/aa997ea0-2936-40bd-884d-3af8a0e064dc/640.webp",
  "page": "https://back-cover.vercel.app/album/aa997ea0-2936-40bd-884d-3af8a0e064dc",
  "line": "Nile Rodgers plays guitar here. You may know that guitar from “Let’s Dance” by David Bowie."
}
```

`colour` is the main colour of the cover. `line` is `null` if there is nothing to tell. Only the record of the day has a `date`. Its cover is up to 640 pixels wide, the others 320.

The record of the day is cached until midnight in Berlin, for an hour at most. The random one is cached for 5 seconds, so two quick requests can get the same record. More than about 30 requests a minute from one IP address get the status 429, and `Retry-After` says how many seconds to wait. Each copy of the server counts for itself, and cached answers don't count.

## Where the data comes from

| What | From |
|---|---|
| Artists, albums and credits | [MusicBrainz](https://musicbrainz.org) |
| Tracks, play counts and similar artists | [ListenBrainz](https://listenbrainz.org) |
| Covers | [Cover Art Archive](https://coverartarchive.org) |
| Texts about artists | [Wikipedia](https://www.wikipedia.org) |
| Songs to play | Spotify's embedded player |

There is no database. The server asks these services when someone opens a page and keeps the answers for up to a month. MusicBrainz allows one request per second, so a page nobody has opened before can take a few seconds. After 8 seconds at most, it shows what it has and a "Try again" button.

Well-known artists and albums are also stored in `src/data`. That makes the search quick and keeps old links with Spotify IDs working. The scripts that build these files are in `scripts`. The lines about people are written one by one in `scripts/day-lines.txt`, and `build-days.mjs` checks them against the credits.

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

The code is under the [MIT licence](LICENSE). That doesn't cover the album covers, the texts or the music data, including `src/data`. They belong to their owners and have their own terms.
