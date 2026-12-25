import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { z } from "zod";
import { art, PosterRow, Section } from "@/components/public/title-parts";
import type { Card } from "@/lib/sources/catalog";
import { calendarZone } from "@/lib/public/calendar";
import { person as loadPerson } from "@/lib/public/catalog";
import { countryNames } from "@/lib/public/domain";
import { regionCode } from "@/lib/public/region";
import { formatDay, todayIn } from "@/lib/public/release";
import { publicMetadata } from "@/lib/public/seo";

type Props = {params: Promise<{region: string; id: string}>};
const tmdbId = z.string().regex(/^[1-9]\d{0,8}$/).transform(Number);

async function load({params}: Props) {
  const {region, id} = await params;
  const code = regionCode(region);
  const parsed = tmdbId.safeParse(id);
  if (!parsed.success) notFound();
  return {region, code, id: parsed.data, who: await loadPerson(parsed.data).catch(() => undefined)};
}

// Served from the cache and rebuilt in the background at most this often, so traffic spikes never hit TMDB or the database per visit.
// Rendered per visit, never stored as ISR: the set of title ids times countries is endless, and each stored page is a paid write.
export const dynamic = "force-dynamic";

export async function generateMetadata(props: Props) {
  const {region, id, who} = await load(props);
  return publicMetadata(`/${region}/person/${id}`, who ? who.name : "Person",
    who ? `${who.name}: upcoming releases, known-for titles and filmography.` : "Cast and crew.", false);
}

function age(birth: string, until: string) {
  const [by, bm, bd] = birth.split("-").map(Number), [uy, um, ud] = until.split("-").map(Number);
  return uy - by - (um < bm || (um === bm && ud < bd) ? 1 : 0);
}

export default async function PersonPage(props: Props) {
  const {region, code, who} = await load(props);
  if (who === null) notFound();
  if (!who) return <main id="main" className="site-frame inner-page">
    <Link prefetch={false} className="page-back underline" href={"/" + region}>Back to discover</Link>
    <h1 className="mt-6 text-3xl">Profile is unavailable</h1>
    <p className="mt-2 text-muted-foreground">TMDB could not be reached. Try again in a moment.</p>
  </main>;

  const today = todayIn(calendarZone(code));
  type Credit = Card & {media_type: "movie" | "tv"; role: string; vote_count: number};
  const credits: Credit[] = [
    ...who.combined_credits.cast.map(c => ({...c, role: c.character})),
    ...who.combined_credits.crew.map(c => ({...c, role: c.job})),
  ].flatMap(c => !c.adult && (c.media_type === "movie" || c.media_type === "tv") ? [{...c, media_type: c.media_type}] : []);
  const merged = new Map<string, Credit>();
  for (const credit of credits) {
    const key = credit.media_type + credit.id, prior = merged.get(key);
    if (!prior) merged.set(key, {...credit});
    else if (credit.role && !prior.role.includes(credit.role)) prior.role = [prior.role, credit.role].filter(Boolean).join(", ");
  }
  const all = [...merged.values()];
  const when = (c: Credit) => c.release_date ?? c.first_air_date ?? null;
  const known = [...all].filter(c => c.poster_path).sort((a, b) => b.vote_count - a.vote_count).slice(0, 14);
  const upcoming = all.filter(c => { const d = when(c); return !d || d > today; })
    .filter(c => c.poster_path).sort((a, b) => (when(a) ?? "9999").localeCompare(when(b) ?? "9999")).slice(0, 14);
  const dated = all.filter(c => when(c)).sort((a, b) => when(b)!.localeCompare(when(a)!));
  const lived = who.birthday ? age(who.birthday, who.deathday ?? today) : null;

  return <main id="main" className="title-page">
    <article className="title-hero person-hero">
      <div className="site-frame title-hero-grid">
        <nav aria-label="Breadcrumb" className="title-crumbs"><Link prefetch={false} href={"/" + region}>Discover</Link><span aria-hidden="true">/</span><span>People</span></nav>
        <div className="title-poster">{who.profile_path
          ? <Image src={art("h632", who.profile_path)} alt={who.name} fill unoptimized priority sizes="(max-width: 700px) 45vw, 18rem"/>
          : <span className="cast-initials" aria-hidden="true">{who.name.split(" ").map(p => p[0]).slice(0, 2).join("")}</span>}</div>
        <div className="title-copy">
          <p className="title-kind">{who.known_for_department || "Cast and crew"}</p>
          <h1 className="title-name">{who.name}</h1>
          <p className="title-meta">{[
            who.birthday ? `Born ${formatDay(who.birthday)}${!who.deathday && lived !== null ? ` (age ${lived})` : ""}` : null,
            who.deathday ? `Died ${formatDay(who.deathday)}${lived !== null ? ` (aged ${lived})` : ""}` : null,
            who.place_of_birth,
          ].filter(Boolean).join("  ·  ")}</p>
          {who.biography && <details className="person-bio"><summary><span className="title-overview">{who.biography.split("\n")[0]}</span></summary>
            {who.biography.split("\n").slice(1).filter(Boolean).map((para, i) => <p key={i} className="title-overview">{para}</p>)}</details>}
          <div className="title-actions">
            <a className="pill pill-line" href={`https://www.themoviedb.org/person/${who.id}`} target="_blank" rel="noopener noreferrer">TMDB profile <ArrowUpRight size={16} aria-hidden="true"/></a>
          </div>
        </div>
      </div>
    </article>
    <div className="site-frame title-body">
      {upcoming.length > 0 && <Section id="upcoming" title="Upcoming"><PosterRow items={upcoming} slug={region} label="Upcoming titles"/></Section>}
      {known.length > 0 && <Section id="known" title="Known for"><PosterRow items={known} slug={region} label="Known for"/></Section>}
      {dated.length > 0 && <Section id="filmography" title="Filmography" aside={<span className="detail-muted">{dated.length} titles</span>}>
        <ul className="filmography">{dated.slice(0, 120).map(c => <li key={c.media_type + c.id}>
          <span className="film-year">{when(c)!.slice(0, 4)}</span>
          <Link prefetch={false} href={`/${region}/${c.media_type === "tv" ? "tv" : "movie"}/${c.id}`} className="film-name">{c.title ?? c.name}</Link>
          <span className="film-role">{c.media_type === "tv" ? "Series" : "Movie"}{c.role ? ` · ${c.role}` : ""}</span>
        </li>)}</ul>
        <p className="detail-muted season-note">Credits from TMDB for {countryNames.of(code)} visitors; dates are first releases.</p>
      </Section>}
    </div>
  </main>;
}
