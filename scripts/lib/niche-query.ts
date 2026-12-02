/*
 * The Wikidata query behind one people niche (see scripts/people-niches.ts).
 */

import { EXCLUDED_JOBS, type Niche, type Ref } from "../people-niches.ts";

/** Today minus 18 years, as a SPARQL date: nobody younger is imported. */
export function adultCutoff(now = new Date()) {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() - 18);
  return d.toISOString().slice(0, 10);
}

/** Occupation names that mean someone competes in a sport. */
const SPORTING_JOB =
  "player|athlete|golfer|boxer|fighter|martial artist|swimmer|gymnast|cyclist|skater|driver|racer|runner|sprinter|hurdler|jumper|thrower|vaulter|decathlete|heptathlete|cricketer|wrestler|competitor|sportsperson|sportsman|sportswoman";

const values = (refs: Ref[]) => refs.map((r) => `wd:${r.qid}`).join(" ");

/** The SPARQL for one niche. */
export function nicheQuery(n: Niche, cutoff = adultCutoff()): string {
  const since = n.since ? `OPTIONAL { ?st pq:P582 ?end } FILTER(!BOUND(?end) || YEAR(?end) >= ${n.since})` : "";
  // Players of team sports have a playing position; this also drops the odd data error (an actor listed at a club).
  const athlete = "FILTER EXISTS { ?p wdt:P413 [] }";
  const match = {
    league: `?p p:P54 ?st . ?st ps:P54 ?team . ?team wdt:P118 wd:${n.of.qid} . ${since} ${athlete}`,
    team: `?p p:P54 ?st . ?st ps:P54 wd:${n.of.qid} . ${since} ${athlete}`,
    // Kings, presidents and novelists list sports too: only people with a sporting job ("golfer", "tennis player").
    sport: `?p wdt:P641 wd:${n.of.qid} ; wdt:P106 ?job . ?job rdfs:label ?jobName . FILTER(LANG(?jobName) = "en" && REGEX(?jobName, "${SPORTING_JOB}", "i"))`,
    job: `?p wdt:P106 wd:${n.of.qid} .`,
    "genre-groups": `?group wdt:P136 wd:${n.of.qid} . ?p wdt:P463 ?group .`,
  }[n.by];
  const countries = n.countries?.length ? `?p wdt:P27 ?country . VALUES ?country { ${values(n.countries)} }` : "";
  const notJobs = [...EXCLUDED_JOBS, ...(n.notJobs ?? [])];
  return `SELECT ?p (SAMPLE(?label) AS ?name) (MAX(?links) AS ?fame) WHERE {
  {
    SELECT DISTINCT ?p ?links WHERE {
      ${match}
      ${countries}
      ?p wdt:P31 wd:Q5 ; wdt:P18 ?img ; wdt:P569 ?born ; wikibase:sitelinks ?links .
      FILTER(?links >= ${n.minFame})
      FILTER(?born <= "${cutoff}T00:00:00Z"^^xsd:dateTime)
      FILTER NOT EXISTS { ?p wdt:P106 ?bad . VALUES ?bad { ${values(notJobs)} } }
      ${n.noSport ? "FILTER NOT EXISTS { ?p wdt:P641 [] }" : ""}
    }
  }
  OPTIONAL { ?p rdfs:label ?label . FILTER(LANG(?label) = "en") }
} GROUP BY ?p ORDER BY DESC(?fame) ?p LIMIT ${n.limit}`;
}

