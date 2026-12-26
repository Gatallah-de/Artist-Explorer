"use client";
// The records from a shared link, each with a button to keep it.
// Used by the page of shared crates.
import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { unpack } from "@/lib/crate";
import { usePalettes } from "@/lib/cover-colours";
import { useKept } from "@/lib/motion/kept";
import Cover from "./Cover";
import FavButton from "./FavButton";
import Fitted from "./Fitted";
import MusicLink from "./MusicLink";
import Paint from "./Paint";
import Stripes from "./Stripes";

const onHash = (tell: () => void) => { addEventListener("hashchange", tell); return () => removeEventListener("hashchange", tell); };

/** The favourites in a shared link. Only the browser can read them, so the page starts empty. */
export default function SharedCrate() {
  const hash = useSyncExternalStore(onHash, () => location.hash.slice(1), () => null);
  const items = useMemo(() => (hash === null ? undefined : unpack(hash)), [hash]);
  const [picked, setPicked] = useKept("open", "");
  const colours = usePalettes();

  if (!items) {
    return (
      <div className="wrap plain" aria-busy={items === undefined}>
        <Paint />
        <h1 className="name">A record crate</h1>
        {items === null && (
          <>
            <p>This link is broken or incomplete. Ask for it again.</p>
            <Link href="/favorites" className="button">Your own favourites</Link>
          </>
        )}
      </div>
    );
  }
  const now = items.find((r) => r.id === picked);
  const page = colours[now?.cover ?? ""];
  const count = items.length === 1 ? "One favourite" : `${items.length} favourites`;
  return (
    <>
      <Paint palette={page} />
      <div className="wrap hero small steady">
        <div className="say">
          <h1 className="line">A record crate</h1>
          <p className="name"><Fitted>{now?.title ?? count}</Fitted></p>
          {now ? (
            <p className="actions">
              <MusicLink {...now} className="button">Open {now.kind}</MusicLink>
              <FavButton {...now} keep />
            </p>
          ) : <p>Someone shared these with you. Open a stripe and add what you like to your own favourites.</p>}
        </div>
        {now && <MusicLink {...now} className="big wide-only" label={`Open ${now.title}`}><Cover id={now.cover} title={now.title} sizes="360px" eager decorative /></MusicLink>}
      </div>
      <Stripes key={hash} items={items} on={now?.id ?? ""} onPick={setPicked} colours={colours} page={page} label="Shared favourites" />
      <div className="wrap part">
        <h2>All of them</h2>
        <ul className="covers">
          {items.map((r) => (
            <li key={r.id}>
              <MusicLink kind={r.kind} id={r.id} title={r.title} cover={r.cover}>
                <Cover id={r.cover} title={r.title} sizes="(min-width:820px) 190px, 45vw" decorative />
                <b>{r.title}</b>
              </MusicLink>
              <FavButton {...r} keep small />
            </li>
          ))}
        </ul>
        <p className="note">The list is only in the link. Your own favourites stay as they are until you add something.</p>
      </div>
    </>
  );
}
