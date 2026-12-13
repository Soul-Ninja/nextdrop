import Link from "next/link";
import { Film } from "lucide-react";
import { countryCodes } from "@/lib/domain/countries";
import { countryNames } from "@/lib/public/domain";
import { chooseRegion } from "@/app/region-actions";
import { Button } from "@/components/ui/button";

export function Header({region}: {region:string}) {
  const root = "/" + region.toLowerCase();
  return <header className="border-b border-border">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 py-4 md:px-9">
      <Link href={root} className="flex items-center gap-2.5 text-xl font-black tracking-tight">
        <Film aria-hidden="true" className="size-5 text-primary"/>NextDrop
      </Link>
      <nav aria-label="Primary" className="order-last flex w-full flex-wrap gap-x-6 gap-y-2 text-sm font-medium sm:order-none sm:w-auto">
        <Link className="hover:text-primary" href={root}>Radar</Link>
        <Link className="hover:text-primary" href={root+"#updates"}>Latest updates</Link>
        <Link className="hover:text-primary" href={root+"/watchlist"}>Watchlist</Link>
      </nav>
      <form action={chooseRegion} className="flex items-center gap-2">
        <select aria-label="Country" name="region" defaultValue={region} className="control w-32 text-sm">
          {countryCodes.map(id=><option key={id} value={id}>{countryNames.of(id)}</option>)}
        </select>
        <Button type="submit" variant="outline" size="sm">Apply</Button>
      </form>
    </div>
  </header>;
}

export function Footer() {
  return <footer className="border-t border-border">
    <div className="mx-auto max-w-6xl px-5 py-7 text-sm text-muted-foreground md:px-9">
      This product uses the TMDB API but is not endorsed or certified by TMDB.
      {" "}Provider data via <a className="underline" href="https://www.justwatch.com/">JustWatch</a>.
    </div>
  </footer>;
}
