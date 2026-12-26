# Learning from this code

Read the files in this order, from easy to hard. Every file starts with two lines: what it does and who uses it. Each step has one small exercise. Try it on a branch of its own, look at the result with `npm run dev`, and throw it away afterwards if you like.

Good to know before you start: `src/app` holds the pages, `src/components` the parts they are made of, `src/lib` the logic, and `src/server` everything that only runs on the server.

## 1. Small and complete

1. **`src/lib/format.ts`** turns numbers and dates into text, with nothing around it.
   *Exercise:* let songs of an hour or more show their hours too.
2. **`src/components/TrackRow.tsx`** is a component without any state: values go in, one song comes out.
   *Exercise:* show the length of the longest song in bold.
3. **`src/app/not-found.tsx`** is the shortest real page.
   *Exercise:* add a link to Explore.
4. **`src/components/Share.tsx`** has a button that remembers something for a moment.
   *Exercise:* find out what happens if someone presses it twice quickly, and say why.

## 2. Pages and data

5. **`src/app/page.tsx`** shows how a page gets its data on the server and hands it to a component.
   *Exercise:* write down which parts of the home page come from here and which from `HomeRecords.tsx`.
6. **`src/lib/days.ts`** works out the record of the day, the same one for everyone.
   *Exercise:* write a function that says which date a certain record will come up next.
7. **`src/app/api/random/route.ts`** is an address that answers with data instead of a page.
   *Exercise:* let `?year=1977` choose only records from that year.
8. **`src/lib/favorites.ts`** keeps the favourites in the browser and tells every open tab about changes.
   *Exercise:* open the site in two tabs, save an album in one, and follow in the code how the other one hears about it.

## 3. Components with a life of their own

9. **`src/components/Connect.tsx`** suggests names while someone types, with mouse and keyboard.
   *Exercise:* let the Home and End keys jump to the first and the last suggestion.
10. **`src/components/Years.tsx`** reacts at once to a quick drag, but changes the page colour calmly.
    *Exercise:* set `CALM` to 0, drag from 1960 to today, and describe the difference.
11. **`src/lib/player.ts`** starts Spotify's player and copes with everything that can go wrong.
    *Exercise:* draw the states a song can be in, with an arrow for every way from one to another.

## 4. Colours

12. **`src/lib/palette.ts`** finds the six main colours among 2304 pixels.
    *Exercise:* let it look for three colours instead of six and compare a few covers.
13. **`src/lib/colours.ts`** makes a page out of those colours, so that its text can always be read.
    *Exercise:* find a cover whose button hardly stands out, and find the line that decides it.
14. **`src/server/shelves.ts`** finds the covers that have the most of a colour.
    *Exercise:* double `NEAR` and explain why other records come first.

## 5. Asking others

15. **`src/server/musicbrainz.ts`** asks only one question per second and doesn't give up straight away.
    *Exercise:* work out on paper when the third of three simultaneous questions starts.
16. **`src/server/cache.ts`** keeps answers and makes sure nobody waits longer than 8 seconds.
    *Exercise:* explain in your own words why a function given to `cached` has to throw when something fails, instead of returning nothing.
17. **`src/server/music.ts`** puts an artist or album together from several answers.
    *Exercise:* find out which edition of your favourite album provides the track numbers, and why.

## 6. The hard ones

18. **`src/lib/connect.ts`** finds the shortest way between two people over shared albums.
    *Exercise:* draw five people and four albums, choose two of the people, and go through `distances` by hand.
19. **`src/server/people.ts`** finds out who is on which album, although no service knows it exactly.
    *Exercise:* write down three ways a wrong album could get onto a person's page, and the line that prevents each of them.
20. **`src/components/Stripes.tsx`** and **`src/lib/stripes.ts`** open stripes under a mouse that keeps moving, while the stripes move too.
    *Exercise:* take away the check with `glidingUntil`, move the mouse slowly over the row, and describe what goes wrong.
21. **`src/lib/motion/`** lets a cover fly from one page to the next. Read `screen.ts`, `trip.ts`, `leave.ts`, `arrive.ts` and `wash.ts`, in this order.
    *Exercise:* make everything ten times slower, then write down what happens between the click and the landing, step by step.

After that, `tests/unit/lib.spec.ts` is worth reading: each test says in one sentence what the logic has to do.
