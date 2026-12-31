import Link from "next/link";
import { ListHead } from "@/components/public/browse-parts";
import { regionCode } from "@/lib/public/region";
import { publicMetadata } from "@/lib/public/seo";

type Props = {params: Promise<{region: string}>};

export async function generateMetadata({params}: Props) {
  const {region} = await params;
  regionCode(region);
  return publicMetadata(`/${region}/privacy`, "Privacy",
    "No accounts, no tracking, no ads. Your watchlist stays on your device. What NextDrop sends and why.", true);
}

// Every statement here describes the code as it is: update this page whenever storage, requests or third parties change.
export default async function PrivacyPage({params}: Props) {
  const {region} = await params;
  regionCode(region);
  return <main id="main" className="site-frame inner-page list-page">
    <ListHead title="Privacy">
      <p className="watch-intro">NextDrop has no accounts, no analytics, no ads and no tracking. Here is everything the site keeps and sends, in plain words.</p>
    </ListHead>
    <div className="privacy">
      <section>
        <h2>Your watchlist stays on your device</h2>
        <p>Titles you save, their shelf (Plan to watch, Watching, Watched) and your Top picks are stored in your browser&apos;s local storage on this device. We never receive a copy to keep. Clearing this site&apos;s data in your browser deletes the list, and it does not follow you to other phones or browsers.</p>
        <p>When you open your watchlist, the site sends the list of saved titles (only which movie or series, its shelf and the country) to our server so it can fetch fresh release dates and pick recommendations. The server uses the list for that answer only and does not store it. Recommendations are kept in your browser for the current visit so they are not fetched again.</p>
      </section>
      <section>
        <h2>One cookie, for your country</h2>
        <p>If you pick a country, a cookie named <code>nextdrop-region</code> remembers it for a year so the site opens on that country. Without it, the site guesses a starting country from your browser&apos;s language and the approximate country our host reports for your connection, and stores nothing.</p>
        <p>Our host&apos;s bot protection may set its own cookie to remember that your browser passed its check.</p>
      </section>
      <section>
        <h2>Search</h2>
        <p>What you type in the search box is sent to our server, which asks TMDB for matching titles and people. Our code does not save what you search; like any web address, a search can appear for a short time in our host&apos;s request logs.</p>
      </section>
      <section>
        <h2>Services your browser talks to</h2>
        <ul>
          <li><strong>TMDB</strong> serves the posters, photos and platform logos directly to your browser, so it sees your IP address like any website you load images from.</li>
          <li><strong>YouTube</strong> plays trailers. The player loads only when you press play, from YouTube&apos;s privacy-enhanced domain (youtube-nocookie.com).</li>
          <li><strong>Vercel</strong> hosts the site. Like any host it handles your IP address to deliver pages, keeps short-lived request logs, and uses your IP address to limit how many requests one connection can make so the site stays up for everyone.</li>
        </ul>
        <p>Release data comes from TMDB, JustWatch and Movie of the Night; our server fetches it, so those services never see who you are.</p>
      </section>
      <section>
        <h2>What we never do</h2>
        <p>No sign-ups, no email, no analytics or tracking scripts, no advertising, and nothing is sold or shared for marketing.</p>
      </section>
      <section>
        <h2>Questions</h2>
        <p>Open an issue on <a href="https://github.com/Soul-Ninja/nextdrop/issues" target="_blank" rel="noopener noreferrer">GitHub</a>. The site&apos;s code is public, so you can check every statement on this page.</p>
        <p><Link prefetch={false} href={`/${region}`}>Back to Discover</Link></p>
      </section>
    </div>
  </main>;
}
