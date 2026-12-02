/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Wikidata/Commons API responses */
/*
 * Polite access to Wikidata and Wikimedia Commons for the build scripts:
 * one request at a time, backing off on rate limits, 50 items per batch.
 * Used by scripts/import-people.ts and scripts/build-faces.ts.
 */

export const UA = "PlaygroundFacesBuilder/0.2 (offline build script)";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const chunks = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Polite GET: honours Retry-After and backs off on 429/5xx. */
export async function get(url: string, init: RequestInit = {}, accept = "application/json"): Promise<Response> {
  for (let attempt = 0; attempt < 8; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { ...init, headers: { "User-Agent": UA, Accept: accept, ...(init.headers ?? {}) } });
    } catch (e) {
      const cause = (e as { cause?: { code?: string; message?: string } }).cause;
      console.log(`  network error (${cause?.code ?? cause?.message ?? (e as Error).message}) for ${url.slice(0, 80)}, retrying…`);
      await sleep(10_000 * (attempt + 1));
      continue;
    }
    if (res.ok) return res;
    if (res.status === 429 || res.status >= 500) {
      // The query service sometimes limits everyone to one query a minute.
      const wait = Number(res.headers.get("retry-after")) * 1000 || Math.min(90_000, 15_000 * (attempt + 1));
      console.log(`  rate limited (${res.status}), waiting ${Math.round(wait / 1000)}s…`);
      await res.body?.cancel();
      await sleep(wait);
      continue;
    }
    throw new Error(`${res.status} ${url.slice(0, 200)}`);
  }
  throw new Error(`gave up on ${url.slice(0, 200)}`);
}

export async function getJSON(url: string, init?: RequestInit): Promise<any> {
  const res = await get(url, init);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`not JSON from ${url.slice(0, 120)}: ${text.slice(0, 120)}`);
  }
}

/** Runs a SPARQL query on the Wikidata Query Service; returns rows of plain values (entity URIs shortened to Q-ids). */
export async function sparql(query: string): Promise<Record<string, string>[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await get(
        "https://query.wikidata.org/sparql",
        { method: "POST", body: new URLSearchParams({ query }), headers: { "Content-Type": "application/x-www-form-urlencoded" } },
        "application/sparql-results+json",
      );
      const text = await res.text();
      const data = JSON.parse(text);
      return data.results.bindings.map((b: any) =>
        Object.fromEntries(Object.entries<any>(b).map(([k, v]) => [k, String(v.value).replace("http://www.wikidata.org/entity/", "")])),
      );
    } catch (e) {
      // An HTML error page (outage notice) instead of results: wait and try again.
      console.log(`  query failed (${(e as Error).message.slice(0, 80)}), waiting 60s…`);
      await sleep(60_000);
    }
  }
  throw new Error("query service unavailable");
}

/** Full entities (labels, aliases, claims, sitelinks) for up to any number of ids, 50 per request. */
export async function entities(ids: string[], props = "labels|aliases|claims|sitelinks", languages = "en|ko", sitefilter = ""): Promise<Map<string, any>> {
  const out = new Map<string, any>();
  for (const batch of chunks([...new Set(ids)], 50)) {
    const data = await getJSON(
      `https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=${props}&languages=${languages}&ids=${batch.join("|")}` +
        (sitefilter ? `&sitefilter=${sitefilter}` : ""),
    );
    for (const e of Object.values<any>(data.entities ?? {})) if (e.id && !e.missing) out.set(e.id, e);
    await sleep(1000);
  }
  return out;
}

/* ---------- Reading claims ---------- */

const live = (claims: any[] = []) =>
  [...claims]
    .filter((c) => c.rank !== "deprecated")
    .sort((a, b) => Number(b.rank === "preferred") - Number(a.rank === "preferred"));

/** Item ids from a claim list, preferred rank first, deprecated dropped. */
export const itemIds = (claims: any[] = []) => live(claims).flatMap((c) => (c.mainsnak?.datavalue?.value?.id ? [c.mainsnak.datavalue.value.id as string] : []));

/** The first string value of a claim list. */
export const firstString = (claims: any[] = []): string | null => live(claims).find((c) => typeof c.mainsnak?.datavalue?.value === "string")?.mainsnak.datavalue.value ?? null;

/** Year of the first time value of a claim list (birth P569, death P570). */
export const firstYear = (claims: any[] = []): number | null => {
  const t = live(claims).find((c) => c.mainsnak?.datavalue?.value?.time)?.mainsnak.datavalue.value.time as string | undefined;
  return t ? Number(t.slice(1, 5)) * (t.startsWith("-") ? -1 : 1) || null : null;
};

/** Full date of the first time value, when precise to the day. */
export const firstDate = (claims: any[] = []): Date | null => {
  const v = live(claims).find((c) => c.mainsnak?.datavalue?.value?.time)?.mainsnak.datavalue.value;
  if (!v || v.precision < 11) return null;
  const d = new Date(v.time.slice(1, 11) + "T00:00:00Z");
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Years of a time qualifier (P580 start, P582 end) on one statement. */
export const qualifierYear = (claim: any, prop: string): number | null => {
  const t = claim.qualifiers?.[prop]?.[0]?.datavalue?.value?.time as string | undefined;
  return t ? Number(t.slice(1, 5)) || null : null;
};

/** Spells at teams: (team, from, to) from P54 statements. */
export const teamSpells = (claims: any[] = []) =>
  live(claims).flatMap((c) =>
    c.mainsnak?.datavalue?.value?.id ? [{ team: c.mainsnak.datavalue.value.id as string, from: qualifierYear(c, "P580"), to: qualifierYear(c, "P582") }] : [],
  );

/** Sister projects that are not language Wikipedias. */
const NOT_WIKIPEDIA = new Set(["commonswiki", "specieswiki", "metawiki", "mediawikiwiki", "wikidatawiki", "incubatorwiki", "outreachwiki", "foundationwiki", "wikimaniawiki", "sourceswiki"]);
/** Number of language Wikipedias with an article: a rough measure of worldwide fame. */
export const wikipediaCount = (sitelinks: Record<string, unknown> = {}) =>
  Object.keys(sitelinks).filter((k) => /^[a-z_]+wiki$/.test(k) && !NOT_WIKIPEDIA.has(k)).length;

/** The portrait image (P18), preferred rank first. */
export const portrait = (entity: any): string | null => {
  const images = (entity.claims?.P18 ?? []) as any[];
  const best = images.find((c) => c.rank === "preferred") ?? images.find((c) => c.rank !== "deprecated");
  return best?.mainsnak?.datavalue?.value ?? null;
};

/* ---------- Commons ---------- */

export const strip = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();

/**
 * Licences that allow reuse with credit: Creative Commons (CC0, BY, BY-SA),
 * public domain, and government open licences (UK OGL, India GODL, Korea KOGL Type 1).
 */
export const FREE = /^(cc0|public domain|pd\b|pd-|cc[ -]by|ogl|godl|kogl type 1$|attribution$)/i;
export const norm = (t: string) => t.replace(/_/g, " ").trim().replace(/^./, (c) => c.toUpperCase());

export type Credit = { artist: string; license: string; licenseUrl: string; source: string };
export type ImageInfo = { thumb: string; credit: Credit } | { error: string };

/** Licence and thumbnail URL for Commons files, 50 per request. Only free licences get a thumbnail. */
export async function imageInfoAll(files: string[], width: number): Promise<Map<string, ImageInfo>> {
  const out = new Map<string, ImageInfo>();
  for (const batch of chunks(files, 50)) {
    const data = await getJSON(
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata" +
        `&iiurlwidth=${width}&titles=` +
        encodeURIComponent(batch.map((f) => `File:${f}`).join("|")),
    );
    const normalized = new Map<string, string>((data.query?.normalized ?? []).map((n: any) => [n.to, n.from]));
    for (const page of Object.values<any>(data.query?.pages ?? {})) {
      const asked = (normalized.get(page.title) ?? page.title).replace(/^File:/, "");
      const key = batch.find((f) => norm(f) === norm(asked)) ?? asked;
      const info = page.imageinfo?.[0];
      if (!info) {
        out.set(key, { error: "no image info" });
        continue;
      }
      const meta = info.extmetadata ?? {};
      const license = strip(meta.LicenseShortName?.value ?? "");
      if (!FREE.test(license)) {
        out.set(key, { error: `licence not free enough: "${license}"` });
        continue;
      }
      out.set(key, {
        thumb: info.thumburl,
        credit: {
          artist: strip(meta.Artist?.value ?? "Unknown") || "Unknown",
          license,
          licenseUrl: meta.LicenseUrl?.value ?? "",
          source: info.descriptionurl,
        },
      });
    }
    await sleep(1500);
  }
  return out;
}
