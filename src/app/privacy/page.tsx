import type { Metadata } from "next";
import Paint from "@/components/Paint";
import { preview } from "@/lib/preview";

const title = "Privacy";
const description = "What Back Cover stores, and what happens when you play a song.";
export const metadata: Metadata = { title, description, alternates: { canonical: "/privacy" }, openGraph: preview({ title: `${title} — Back Cover`, description }) };

export default function PrivacyPage() {
  return (
    <>
      <Paint />
      <div className="wrap plain">
        <h1 className="name">Privacy</h1>
        <p className="bio">There is no login, no advertising and no tracking on Back Cover. The site itself sets no cookies.</p>
      </div>
      <section className="two" aria-labelledby="spotify-h">
        <div className="wrap">
          <h2 id="spotify-h">When you play a song</h2>
          <p className="bio">Songs play in Spotify’s own player. Nothing is loaded from Spotify until you press a play button. From then on, your browser connects to Spotify. Spotify gets your IP address, details about your browser, and what you play, and may see which site you are on.</p>
          <p className="bio">Spotify sets cookies and may let other companies set cookies too. If you are logged in to Spotify in this browser, it can connect this with your account. Back Cover doesn’t see any of it.</p>
          <p className="bio">Closing the player stops the music, but the cookies stay. You can delete or block them in the settings of your browser. If you never press play, Spotify is never loaded.</p>
          <p className="bio">More from Spotify: <a href="https://www.spotify.com/legal/privacy-policy/">privacy policy</a> and <a href="https://www.spotify.com/legal/cookies-policy/">cookie policy</a>.</p>
        </div>
      </section>
      <section className="wrap part" aria-labelledby="stored-h">
        <h2 id="stored-h">What is stored</h2>
        <p className="bio">Your favourites are saved in this browser. If you share them, the list is in the link itself, in the part after the #, which browsers don’t send to any server. To load covers and colours, and to update favourites from the old version of the site, the browser asks this site for them, without saying who you are.</p>
        <p className="bio">The site runs on Vercel. Like every web host, Vercel processes the IP address and the address of each page you open, to deliver the site and keep it secure. The two <a href="https://github.com/Gatallah-de/back-cover#for-your-own-programs">addresses for other programs</a> keep the IP address in memory for about a minute, to limit how often they can be asked. See <a href="https://vercel.com/legal/privacy-policy">Vercel’s privacy policy</a>.</p>
        <p className="bio">If updating an old favourite is slow, the site notes how long it took, but not which favourite it was.</p>
        <p className="bio">What you search for is sent from this site to MusicBrainz, without your IP address. Covers and texts also come through this site, so MusicBrainz, ListenBrainz, the Cover Art Archive and Wikipedia don’t see you.</p>
        <p className="bio">Questions? Ask on <a href="https://github.com/Gatallah-de/back-cover/issues">GitHub</a>.</p>
      </section>
    </>
  );
}
