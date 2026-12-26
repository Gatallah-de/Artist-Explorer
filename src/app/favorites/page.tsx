"use client";
// The records and artists someone saved, as stripes and as a list, with sharing and the picture to download.
// Next.js shows it at /favorites.
import Link from "next/link";
import { useEffect, useState } from "react";
import Cover from "@/components/Cover";
import Fitted from "@/components/Fitted";
import MusicLink from "@/components/MusicLink";
import Paint from "@/components/Paint";
import Share from "@/components/Share";
import Stripes from "@/components/Stripes";
import { themeOf, type Palettes } from "@/lib/colours";
import { MOST, pack, shareable } from "@/lib/crate";
import { removeFavorite, useFavorites, type Favorite } from "@/lib/favorites";
import { isMbid } from "@/lib/ids";
import { drawPoster } from "@/lib/poster";

export default function FavoritesPage() {
  const favorites = useFavorites();
  const [picked, setPicked] = useState("");
  const colours = useColours(favorites);
  const now = favorites.find((f) => f.id === picked) ?? favorites[0];

  if (!now) {
    return (
      <div className="wrap plain">
        <Paint />
        <h1 className="name">Favourites</h1>
        <p>Nothing saved yet. Open an artist or album and press “Add to favourites”. The list stays in this browser.</p>
        <Link href="/" className="button">Look at some records</Link>
      </div>
    );
  }
  const ready = shareable(favorites);
  const items = favorites.map((f) => ({ id: f.id, kind: f.kind, title: f.title, cover: f.cover }));
  const link = { kind: now.kind, id: now.id, title: now.title, cover: now.cover };
  return (
    <>
      <Paint palette={colours[now.cover ?? ""]} />
      <div className="wrap hero small">
        <div className="say">
          <h1 className="line">Favourites</h1>
          <p className="name"><Fitted>{now.title}</Fitted></p>
          <div className="actions">
            <MusicLink {...link} className="button">Open {now.kind}</MusicLink>
            {ready.length > 0 && <Share title="A record crate" url={() => `${location.origin}/crate#${pack(favorites)}`} />}
            {ready.length > 0 && <Download items={ready} colours={colours} />}
          </div>
        </div>
        <MusicLink {...link} className="big wide-only" label={`Open ${now.title}`}><Cover id={now.cover} title={now.title} sizes="360px" eager decorative /></MusicLink>
      </div>
      <Stripes items={items} on={now.id} onPick={setPicked} colours={colours} page={colours[now.cover ?? ""]} label="Your favourites" />
      <div className="wrap part">
        <Group colours={colours} title="Artists" items={favorites.filter((f) => f.kind === "artist")} />
        <Group colours={colours} title="Albums" items={favorites.filter((f) => f.kind === "album")} />
        <p>The list stays in this browser. If you share it, it is in the link itself{favorites.length > MOST && `, with your latest ${MOST}`}.</p>
      </div>
    </>
  );
}

function Download({ items, colours }: { items: Favorite[]; colours: Palettes }) {
  const [failed, setFailed] = useState(false);
  async function download() {
    const picture = await drawPoster(items, colours).catch(() => null);
    setFailed(!picture);
    if (!picture) return;
    const href = URL.createObjectURL(picture);
    Object.assign(document.createElement("a"), { href, download: "back-cover.png" }).click();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  }
  return (
    <>
      <button type="button" className="button second" onClick={() => void download()}>Download a picture</button>
      <span role="status">{failed && "That didn’t work. Please try again."}</span>
    </>
  );
}

function useColours(favorites: Favorite[]) {
  const [colours, setColours] = useState<Palettes>({});
  const ids = [...new Set(favorites.map((f) => f.cover ?? ""))].filter((id) => isMbid(id) && !(id in colours)).slice(0, 60).join(",");
  useEffect(() => {
    if (!ids) return;
    let gone = false;
    fetch(`/api/colours?ids=${ids}`)
      .then((r) => r.json())
      // What didn’t load counts as done, so this doesn’t ask forever
      .then((found: Palettes) => { if (!gone) setColours((c) => ({ ...c, ...Object.fromEntries(ids.split(",").map((id) => [id, null])), ...found })); })
      .catch(() => undefined);
    return () => { gone = true; };
  }, [ids]);
  return colours;
}

function Group({ title, items, colours }: { title: string; items: Favorite[]; colours: Palettes }) {
  if (!items.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <ul className="covers">
        {[...items].sort((a, b) => a.title.localeCompare(b.title)).map((f) => (
          <li key={f.id}>
            <MusicLink kind={f.kind} id={f.id} title={f.title} cover={f.cover}>
              <Cover id={f.cover} title={f.title} sizes="(min-width:820px) 190px, 45vw" decorative tint={colours[f.cover ?? ""]?.length ? themeOf(colours[f.cover ?? ""]).bg : undefined} />
              <b>{f.title}</b>
            </MusicLink>
            <button type="button" className="text" aria-label={`Remove ${f.title}`} onClick={() => removeFavorite(f.kind, f.id)}>Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
