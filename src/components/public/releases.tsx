import Link from "next/link";
import { Disc3, Film, MonitorPlay, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { releaseDate, statusLabel, typeLabel, type Release } from "@/lib/public/domain";
import { Countdown } from "./watchlist";
import { countdownTarget } from "@/lib/public/domain";

export function ReleaseRow({row, linked = false}:{row:Release;linked?:boolean}) {
  const target = countdownTarget(row);
  const Icon = row.release_type === "theatrical" ? Ticket : row.release_type === "physical" ? Disc3
    : row.release_type === "subscription" ? MonitorPlay : Film;
  return <li className="release-row">
    <span className="release-glyph" data-kind={row.release_type} aria-hidden="true"><Icon size={19}/></span>
    <div className="min-w-0">
      {linked && <Link prefetch={false} className="mb-1 inline-block text-lg leading-tight font-semibold hover:text-primary"
        href={"/"+row.region.toLowerCase()+"/titles/"+row.title_id}>{row.title}</Link>}
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{typeLabel[row.release_type]}</Badge>
        <Badge variant={row.status === "confirmed" ? "secondary" : "outline"}>{statusLabel[row.status]}</Badge>
      </div>
      {(row.provider || row.edition_key) && <p className="mt-1 text-sm text-muted-foreground">
        {[row.provider,row.edition_key].filter(Boolean).join(" · ")}
      </p>}
      {!linked && row.evidence_links.length > 0 && <ul className="mt-2 flex flex-wrap gap-3 text-sm">
        {row.evidence_links.map(source=><li key={source}><a className="underline hover:text-primary" href={source}>
          Evidence from {new URL(source).hostname}
        </a></li>)}
      </ul>}
    </div>
    <div className="release-when flex flex-col gap-1 text-sm sm:text-right">
      <strong className="release-date">{releaseDate(row)}</strong>
      {target && <Countdown target={target}/>}
      {!linked && row.last_verified_at && <span className="text-muted-foreground">
        Checked {new Date(row.last_verified_at).toISOString().slice(0,10)} UTC
      </span>}
    </div>
  </li>;
}
