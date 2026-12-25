// The homepage for every country but India, rendered per visit and never stored: the proxy rewrites /us, /gb… here,
// so a crawl across ~250 countries costs no ISR writes. India stays cached at /in.
export { default, generateMetadata } from "../page";
export const dynamic = "force-dynamic";
