import { permanentRedirect } from "next/navigation";

// Film pages moved to /{region}/movie/{id}; keep old links working.
export default async function FilmRedirect({params}: {params: Promise<{region: string; id: string}>}) {
  const {region, id} = await params;
  permanentRedirect(`/${region}/movie/${encodeURIComponent(id)}`);
}
