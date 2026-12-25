"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Search from "./Search";

const MENU = [["/", "Home"], ["/favorites", "Favourites"], ["/about", "About"]] as const;

/** Name, menu and search. The home page has its own, larger search. */
export default function Header() {
  const path = usePathname();
  return (
    <header className="wrap top">
      <Link href="/" className="brand">Artist Explorer</Link>
      <nav aria-label="Main">
        {MENU.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
      </nav>
      {path !== "/" && <Search key={path} />}
    </header>
  );
}
