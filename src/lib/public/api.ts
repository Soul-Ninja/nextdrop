import { z } from "zod";
import { querySchema, releaseFilters } from "./domain";
import { titles, title, releases, updates } from "./read";

export async function handle(request: Request, route: "titles" | "releases" | "updates", id?: string) {
  const params = new URL(request.url).searchParams;
  if (new Set(params.keys()).size !== params.size)
    return Response.json({error:"Repeated parameter"}, {status:400});
  const allowed = ["region","limit","cursor", ...(route === "releases" ? ["from","to","provider"]
    : route === "titles" && !id ? ["q"] : [])];
  if ([...params.keys()].some(key => !allowed.includes(key)))
    return Response.json({error:"Unknown parameter"}, {status:400});
  const q = querySchema.safeParse(Object.fromEntries([...params].filter(([k]) => ["region","limit","cursor"].includes(k))));
  const filters = releaseFilters.safeParse(Object.fromEntries([...params].filter(([k]) => ["from","to","provider"].includes(k))));
  const search = z.string().trim().max(100).safeParse(params.get("q") ?? "");
  if (!q.success || !filters.success || !search.success || (id && !z.uuid().safeParse(id).success))
    return Response.json({error:"Invalid parameter"}, {status:400});
  try {
    const result = route === "updates" ? await updates(q.data)
      : route === "releases" ? await releases(q.data,filters.data)
      : id ? await title(q.data,id) : await titles(q.data,search.data);
    return result ? Response.json(result) : Response.json({error:"Title unavailable in this region"}, {status:404});
  } catch {
    return Response.json({error:"Release data temporarily unavailable"}, {status:503});
  }
}
