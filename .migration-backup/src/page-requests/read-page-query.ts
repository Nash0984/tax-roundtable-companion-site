import { isStaticExportBuild } from "@/site-content/load-site-content";

export type PageSearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Reads a page's query string. The demo copy is plain HTML with no server, so it cannot
 * read the query string when it is built. There the browser script applies it instead.
 */
export async function readPageQuery(searchParams: PageSearchParams): Promise<URLSearchParams> {
  if (isStaticExportBuild()) return new URLSearchParams();
  const values = await searchParams;
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === "string") query.set(name, first.slice(0, 200));
  }
  return query;
}
