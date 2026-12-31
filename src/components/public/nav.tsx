"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Clapperboard, Compass, Flame, LayoutGrid, Telescope, Tv } from "lucide-react";

// Primary navigation: every item is its own page, marked current by path.
export function PrimaryNav({root}: {root: string}) {
  const path = usePathname();
  const under = (page: string) => path === root + page || path.startsWith(root + page + "/");
  const links = [
    {href: root, label: "Discover", on: path === root, icon: Compass},
    {href: root + "/find", label: "Find", on: under("/find"), icon: Telescope},
    {href: root + "/trending", label: "Trending", on: under("/trending"), icon: Flame},
    {href: root + "/theatres", label: "Theatres", on: under("/theatres"), icon: Clapperboard},
    {href: root + "/ott", label: "OTT", on: under("/ott"), icon: Tv},
    // Six tabs fit a phone's bar; Platforms stays one tap away from OTT and the footer there.
    {href: root + "/platforms", label: "Platforms", on: under("/platforms"), icon: LayoutGrid, phone: false},
    {href: root + "/watchlist", label: "Watchlist", on: under("/watchlist"), icon: Bookmark, keep: true},
  ];
  return <nav aria-label="Primary" className="primary-nav">
    {links.map(({href, label, on, icon: Icon, keep, phone}) => <Link key={label} href={href} aria-current={on ? "page" : undefined}
      data-icon={keep ? "keep" : undefined} data-phone={phone === false ? "hide" : undefined}>
      <Icon aria-hidden="true" size={15}/>{label}
    </Link>)}
  </nav>;
}
