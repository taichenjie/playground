/* eslint-disable @typescript-eslint/no-explicit-any -- loosely shaped Wikidata/Commons API responses */
/*
 * Builds the people photo set (Guess the Celebrity, Athlete and YouTuber)
 * from two lists: the hand-picked scripts/faces-roster.ts (Wikipedia titles)
 * and the phase B import, scripts/people-import.json (Wikidata ids, written
 * by `npm run people:import`).
 *
 * For each person it looks them up on Wikidata, takes their portrait image
 * (P18) from Wikimedia Commons, keeps it only if the licence allows reuse
 * with credit, saves a compressed WebP copy under a neutral file name
 * (straight to Cloudflare R2 when its keys are in .env.local, otherwise to
 * public/faces/; see scripts/lib/photo-store.ts), records the credit, and
 * works out the filter tags (teams, leagues, positions, decades, groups,
 * genres, gender; see src/features/whos-that/tags.ts).
 *
 * Incremental and polite: lookups are batched (50 per request), downloads
 * go one at a time, and people already in faces.json keep their photo and
 * review status (their tags are refreshed).
 *
 *   npm run faces                  everything new
 *   npm run faces -- --max 50      at most 50 new photos this run (a sample)
 *   npm run faces -- --repair      download again any photo missing from R2 (or public/faces)
 *   npm run faces -- --import x.json   use another import list (a hand-made sample)
 *   npm run faces -- --no-roster   skip the hand-picked roster this run (its faces stay as they are)
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { ROSTER, type Category } from "./faces-roster.ts";
import { IMPORT_FILE, type Imported } from "./people-niches.ts";
import { adultCutoff } from "./lib/niche-query.ts";
import { hasPhoto, localPath, photoTarget, putPhoto } from "./lib/photo-store.ts";
import {
  chunks,
  entities,
  firstDate,
  firstYear,
  get,
  getJSON,
  imageInfoAll,
  itemIds,
  norm,
  portrait,
  sleep,
  teamSpells,
  wikipediaCount,
  type Credit,
} from "./lib/wikimedia.ts";
import { EXCLUDED_JOB, MUSICAL_GROUP, decadesPlayed, genderTag, genreBuckets, isSeniorTeam, positionLabel, type Tags } from "../src/features/whos-that/tags.ts";

const OUT_JSON = "src/features/whos-that/faces.json";
/** Wikimedia only serves thumbnails at standard widths (250, 330, 500, 960 …). */
const WIDTH = 500;
/** Width of the stored WebP. */
const PHOTO_WIDTH = 480;

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const MAX_NEW = Number(arg("--max") ?? Infinity);
const REPAIR = process.argv.includes("--repair");
/** Another import list instead of scripts/people-import.json (for trying a small sample). */
const IMPORT = arg("--import") ?? IMPORT_FILE;
/** Skip the hand-picked roster (its faces are kept as they are): a quicker run when only trying the import. */
const NO_ROSTER = process.argv.includes("--no-roster");
const roster = NO_ROSTER ? [] : ROSTER;

export type Region = "korea" | "anglo" | "europe" | "latam" | "asia" | "africa" | "other";

export type Face = {
  id: string;
  qid: string;
  name: string;
  /** Other accepted answers: Wikidata aliases, plus the Korean name where there is one. */
  aliases: string[];
  category: Category;
  korean: boolean;
  /** Storage key, e.g. "faces/4494d37b3d06-1a2b3c4d.webp" — served from public/ locally or from R2. */
  image: string;
  credit: Credit;
  /** Filter metadata from Wikidata, refreshed on every run. */
  region: Region;
  /** ISO country code of citizenship, lower case ("us", "kr"), or "" if unknown. */
  country: string;
  born: number | null;
  /** Main sport for athletes ("Football", "Basketball"), else null. */
  sport: string | null;
  /** Number of language Wikipedias with an article: a rough measure of worldwide fame. */
  fame: number;
  /** More filter tags: team, league, position, decade, group, genre, gender. */
  tags?: Tags;
  /** The import niches this person came from; absent for the hand-picked roster. */
  niches?: string[];
  /**
   * A person's decision from the review page. "unreviewed": the automatic
   * photo checks decide. "allowed": play it even if a check fails.
   * "rejected": never play it.
   */
  status: "unreviewed" | "allowed" | "rejected";
};

type Person = {
  qid: string;
  name: string;
  aliases: string[];
  file: string;
  countries: string[];
  born: number | null;
  birthDate: Date | null;
  sports: string[];
  fame: number;
  gender: string[];
  spells: { team: string; from: number | null; to: number | null }[];
  positions: string[];
  groups: string[];
  genres: string[];
  jobs: string[];
};

/** A Wikidata person entity as a Person, or a reason it can't be used. */
function personOf(entity: any, fallbackName: string): Person | string {
  const isHuman = (entity.claims?.P31 ?? []).some((c: any) => c.mainsnak?.datavalue?.value?.id === "Q5");
  if (!isHuman) return `${entity.id} is not a person`;
  const file = portrait(entity);
  if (!file) return `${entity.id} has no portrait image`;
  const name: string = entity.labels?.en?.value ?? fallbackName;
  const aliases = new Set<string>((entity.aliases?.en ?? []).map((a: any) => a.value as string));
  if (entity.labels?.ko?.value) aliases.add(entity.labels.ko.value);
  aliases.delete(name);
  const c = entity.claims ?? {};
  return {
    qid: entity.id,
    name,
    aliases: [...aliases],
    file,
    countries: itemIds(c.P27),
    born: firstYear(c.P569),
    birthDate: firstDate(c.P569),
    sports: itemIds(c.P641),
    fame: wikipediaCount(entity.sitelinks),
    gender: itemIds(c.P21),
    spells: teamSpells(c.P54),
    positions: itemIds(c.P413),
    groups: itemIds(c.P463),
    genres: itemIds(c.P136),
    jobs: itemIds(c.P106),
  };
}

/** Looks up Wikipedia titles (50 per request), following redirects so renamed articles still match. */
async function resolveTitles(titles: string[], failures: string[]): Promise<Map<string, Person>> {
  const found = new Map<string, Person>();
  for (const batch of chunks(titles, 50)) {
    const wp = await getJSON("https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&titles=" + encodeURIComponent(batch.join("|")));
    const steps = new Map<string, string>([
      ...(wp.query?.normalized ?? []).map((n: any) => [norm(n.from), norm(n.to)] as [string, string]),
      ...(wp.query?.redirects ?? []).map((r: any) => [norm(r.from), norm(r.to)] as [string, string]),
    ]);
    const canonical = new Map<string, string>();
    for (const t of batch) {
      let c = norm(t);
      for (let i = 0; i < 3 && steps.has(c); i++) c = steps.get(c)!;
      canonical.set(t, c);
    }
    const data = await getJSON(
      "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&sites=enwiki&redirects=yes" +
        "&props=labels|aliases|claims|sitelinks&languages=en|ko&titles=" +
        encodeURIComponent(batch.map((t) => canonical.get(t)!).join("|")),
    );
    const byTitle = new Map<string, any>();
    for (const entity of Object.values<any>(data.entities ?? {})) {
      const t = entity.sitelinks?.enwiki?.title;
      if (t) byTitle.set(norm(t), entity);
    }
    for (const title of batch) {
      const entity = byTitle.get(canonical.get(title)!);
      if (!entity) {
        failures.push(`${title}: no Wikidata match (check the exact Wikipedia title)`);
        continue;
      }
      const p = personOf(entity, title);
      if (typeof p === "string") failures.push(`${title}: ${p}`);
      else found.set(title, p);
    }
    await sleep(1500);
  }
  return found;
}

/** Looks up imported people by Wikidata id. */
async function resolveIds(people: Imported[], failures: string[]): Promise<Map<string, Person>> {
  const found = new Map<string, Person>();
  const all = await entities(people.map((p) => p.qid));
  for (const p of people) {
    const entity = all.get(p.qid);
    if (!entity) {
      failures.push(`${p.name} (${p.qid}): not on Wikidata any more`);
      continue;
    }
    const person = personOf(entity, p.name);
    if (typeof person === "string") failures.push(`${p.name}: ${person}`);
    else found.set(p.qid, person);
  }
  return found;
}

type Described = { label: string; iso: string; continents: string[]; leagues: string[]; types: string[] };

/** English label, ISO code, continents, league and type for countries, sports, teams and the rest. */
async function describeAll(ids: string[]): Promise<Map<string, Described>> {
  const out = new Map<string, Described>();
  const all = await entities(ids, "labels|claims|sitelinks", "en", "enwiki");
  for (const [id, e] of all) {
    const iso = (e.claims?.P297 ?? []).find((c: any) => c.rank !== "deprecated")?.mainsnak?.datavalue?.value ?? "";
    out.set(id, {
      // A few items (Serie A, the NHL) lack an English label; their English Wikipedia title stands in.
      label: e.labels?.en?.value ?? e.sitelinks?.enwiki?.title ?? "",
      iso: String(iso).toLowerCase(),
      continents: itemIds(e.claims?.P30),
      leagues: itemIds(e.claims?.P118),
      types: itemIds(e.claims?.P31),
    });
  }
  return out;
}

const ANGLO = new Set(["us", "gb", "ca", "au", "ie", "nz"]);
const CONTINENT: Record<string, Region> = { Q46: "europe", Q48: "asia", Q15: "africa", Q18: "latam", Q538: "anglo", Q55643: "anglo" };

/** Countries whose Wikidata entry lacks a continent. */
const ISO_REGION: Record<string, Region> = { in: "asia", cn: "asia", jp: "asia", sg: "asia", id: "asia", my: "asia", sn: "africa" };

/** Sport names grouped for the filter; the first listed sport that maps here wins over oddities. */
const SPORT: Record<string, string> = {
  "association football": "Football",
  basketball: "Basketball",
  tennis: "Tennis",
  baseball: "Baseball",
  golf: "Golf",
  "professional golf": "Golf",
  "Formula One": "Motor racing",
  "auto racing": "Motor racing",
  "kart racing": "Motor racing",
  boxing: "Combat sports",
  "mixed martial arts": "Combat sports",
  "competitive swimming": "Swimming",
  swimming: "Swimming",
  athletics: "Athletics",
  "American football": "American football",
  "ice hockey": "Ice hockey",
  cricket: "Cricket",
  "figure skating": "Skating",
  "speed skating": "Skating",
  "short-track speed skating": "Skating",
  "artistic gymnastics": "Gymnastics",
  gymnastics: "Gymnastics",
  esports: "Esports",
  archery: "Archery",
  badminton: "Badminton",
  "table tennis": "Table tennis",
  motorsport: "Motor racing",
  "Grand Prix motorcycle racing": "Motor racing",
  "motorcycle racing": "Motor racing",
  chess: "Chess",
  skateboarding: "Action sports",
  snowboarding: "Action sports",
  "freestyle skiing": "Action sports",
  surfing: "Action sports",
  "alpine skiing": "Skiing",
  "sport of athletics": "Athletics",
  "track and field": "Athletics",
  marathon: "Athletics",
  "pole vault": "Athletics",
  "long-distance running": "Athletics",
  kickboxing: "Combat sports",
  "professional boxing": "Combat sports",
  "professional wrestling": "Combat sports",
  karate: "Combat sports",
  judo: "Combat sports",
  taekwondo: "Combat sports",
  wrestling: "Combat sports",
  "Brazilian jiu-jitsu": "Combat sports",
  "Formula Three": "Motor racing",
  "FIA Formula 2 Championship": "Motor racing",
  "formula racing": "Motor racing",
  "IndyCar Series": "Motor racing",
  "NASCAR Cup Series": "Motor racing",
  "GP2 Series": "Motor racing",
  "motorcycle road racing": "Motor racing",
  rallying: "Motor racing",
  "Canadian football": "American football",
  cycling: "Cycling",
  "road bicycle racing": "Cycling",
  "road cycling": "Cycling",
  "track cycling": "Cycling",
  rugby: "Rugby",
  "rugby union": "Rugby",
  "rugby league": "Rugby",
  weightlifting: "Weightlifting",
  volleyball: "Volleyball",
  "beach volleyball": "Volleyball",
};

/** Hand fixes where Wikidata is missing or wrong, by name. */
const FIXES: Record<string, Partial<Pick<Face, "region" | "country" | "sport">>> = {
  "Narendra Modi": { region: "asia", country: "in" },
  "Robert Lewandowski": { sport: "Football" },
  "Sadio Mané": { region: "africa", country: "sn" },
  "JianHao Tan": { region: "asia", country: "sg" },
  "Joko Widodo": { region: "asia", country: "id" },
  "Jang Mi-ran": { sport: "Weightlifting" },
};

/** Region for the filters, from the first citizenship that maps to one. */
function regionFor(korean: boolean, countries: { iso: string; continents: string[] }[]): Region {
  if (korean) return "korea";
  for (const c of countries) {
    if (ANGLO.has(c.iso)) return "anglo";
    if (ISO_REGION[c.iso]) return ISO_REGION[c.iso];
    if (c.iso === "kr") return "korea";
    // North America outside the US and Canada: Mexico, Central America, the Caribbean.
    if (c.continents.includes("Q49")) return "latam";
    for (const k of c.continents) if (CONTINENT[k]) return CONTINENT[k];
  }
  return "other";
}

/** Filter tags for one person (see src/features/whos-that/tags.ts). */
function tagsFor(p: Person, category: Category, sport: string | null, d: Map<string, Described>): Tags {
  const label = (q: string) => d.get(q)?.label ?? "";
  const tags: Tags = {};
  const gender = genderTag(p.gender);
  if (gender) tags.gender = [gender];
  if (category === "athletes") {
    const teams = [...new Set(p.spells.map((s) => s.team))].filter((t) => label(t) && isSeniorTeam(label(t)));
    if (teams.length) tags.team = teams.map(label);
    // Clubs' leagues, leaving out one-season items ("2019 J1 League").
    const leagues = [...new Set(teams.flatMap((t) => d.get(t)?.leagues ?? []))].map(label).filter((l) => l && !/^\d{4}/.test(l));
    if (leagues.length) tags.league = leagues;
    const positions = [...new Set(p.positions.map((q) => positionLabel(label(q), sport)).filter((x): x is string => !!x))].slice(0, 2);
    if (positions.length) tags.position = positions;
    // Only club spells count: national and Davis Cup teams say little about when someone played.
    const decades = decadesPlayed(
      p.spells.filter((s) => d.get(s.team)?.leagues.length),
      p.born,
      new Date().getUTCFullYear(),
    );
    if (decades.length) tags.decade = decades;
  } else {
    const groups = p.groups.filter((g) => (d.get(g)?.types ?? []).some((t) => MUSICAL_GROUP.test(label(t)))).map(label).filter(Boolean);
    if (groups.length) tags.group = groups;
    const genres = genreBuckets(p.genres.map(label));
    if (genres.length) tags.genre = genres;
  }
  return tags;
}

/**
 * Resizes and compresses a photo to WebP and stores it under a key that
 * includes a hash of its bytes, so a replaced photo gets a new URL and
 * CDN caches never serve a stale one.
 */
async function saveWebp(id: string, input: Buffer): Promise<string> {
  const webp = await sharp(input).rotate().resize({ width: PHOTO_WIDTH, withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
  const hash = createHash("sha1").update(webp).digest("hex").slice(0, 8);
  const key = `faces/${id}-${hash}.webp`;
  await putPhoto(key, webp);
  return key;
}

/** Imported people must be adults: a full birth date at least 18 years ago, or a birth year 19 or more years ago. */
function isAdult(p: Person, cutoff: string) {
  if (p.birthDate) return p.birthDate.toISOString().slice(0, 10) <= cutoff;
  return p.born !== null && p.born < Number(cutoff.slice(0, 4));
}

type Entry = { key: string; category: Category; korean: boolean | null; niches?: string[]; sport?: string; person: Person };

async function main() {
  console.log(photoTarget === "r2" ? "New photos go straight to R2." : "New photos go to public/faces (no R2 keys).");
  const existing: Face[] = existsSync(OUT_JSON) ? JSON.parse(readFileSync(OUT_JSON, "utf8")) : [];
  const byQid = new Map(existing.map((f) => [f.qid, f]));
  const imported: Imported[] = existsSync(IMPORT) ? JSON.parse(readFileSync(IMPORT, "utf8")) : [];
  const failures: string[] = [];

  console.log(`Looking up ${roster.length} hand-picked people and ${imported.length} imported people on Wikidata…`);
  const fromRoster = await resolveTitles(
    roster.map((r) => r.title),
    failures,
  );
  const fromImport = await resolveIds(imported, failures);

  // The hand-picked roster first: it wins when someone is in both.
  const entries: Entry[] = [];
  const seen = new Set<string>();
  for (const r of roster) {
    const person = fromRoster.get(r.title);
    if (!person || seen.has(person.qid)) continue;
    seen.add(person.qid);
    entries.push({ key: r.title, category: r.category, korean: !!r.korean, person });
  }
  const cutoff = adultCutoff();
  let minors = 0;
  for (const i of imported) {
    const person = fromImport.get(i.qid);
    if (!person || seen.has(person.qid)) continue;
    seen.add(person.qid);
    if (!isAdult(person, cutoff)) {
      minors++;
      continue;
    }
    entries.push({ key: i.name, category: i.category, korean: null, niches: i.niches, sport: i.sport, person });
  }

  console.log("Reading countries, teams, leagues, groups and genres…");
  const people = entries.map((e) => e.person);
  const d = await describeAll([...new Set(people.flatMap((p) => [...p.countries, ...p.sports, ...p.spells.map((s) => s.team), ...p.positions, ...p.groups, ...p.genres, ...p.jobs]))]);
  // Second round: the leagues teams play in, and what kind of thing each group is.
  const more = [...new Set([...d.values()].flatMap((x) => [...x.leagues]).concat(people.flatMap((p) => p.groups.flatMap((g) => d.get(g)?.types ?? []))))].filter((q) => !d.has(q));
  for (const [k, v] of await describeAll(more)) d.set(k, v);

  const usable = entries.filter((e) => {
    const bad = e.person.jobs.map((q) => d.get(q)?.label ?? "").find((l) => EXCLUDED_JOB.test(l));
    if (bad) failures.push(`${e.key}: left out (${bad})`);
    return !bad;
  });

  const needInfo = [...new Set(usable.filter((e) => !byQid.has(e.person.qid)).map((e) => e.person.file))];
  console.log(`Reading licences for ${needInfo.length} new photos on Commons…`);
  const infos = await imageInfoAll(needInfo, WIDTH);

  // With --no-roster, faces not looked up this run stay exactly as they were.
  const out: Face[] = NO_ROSTER ? existing.filter((f) => !usable.some((e) => e.person.qid === f.qid)) : [];
  const save = () => {
    const sorted = [...out].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name) || a.qid.localeCompare(b.qid));
    writeFileSync(OUT_JSON, `${JSON.stringify(sorted, null, 1)}\n`);
  };

  let downloaded = 0;
  let repaired = 0;
  let converted = 0;
  let deferred = 0;
  for (const e of usable) {
    const person = e.person;
    const id = createHash("sha1").update(`whos-that:${person.qid}`).digest("hex").slice(0, 12);
    const prior = byQid.get(person.qid);
    let image = prior?.image;
    let credit = prior?.credit;
    try {
      // Only --repair looks for missing photos (one lookup each), so plain runs stay quick.
      const missing = !!prior && REPAIR && !(await hasPhoto(prior.image));
      if (prior && /\.(jpe?g|png)$/i.test(prior.image) && existsSync(localPath(prior.image))) {
        // One-off migration of early downloads to compressed WebP.
        image = await saveWebp(id, readFileSync(localPath(prior.image)));
        unlinkSync(localPath(prior.image));
        converted++;
      } else if ((!prior || missing) && downloaded + repaired >= MAX_NEW) {
        // Over this run's --max: new people wait for the next run, missing photos stay missing.
        if (!prior) {
          deferred++;
          continue;
        }
      } else if (!prior || missing) {
        let thumb: string;
        if (prior) {
          // Repair: the same Commons file the credit points to.
          const file = decodeURIComponent(prior.credit.source.replace(/^.*\/File:/, "")).replace(/_/g, " ");
          const info = (await imageInfoAll([file], WIDTH)).get(file);
          if (!info || "error" in info) throw new Error(`can't repair photo: ${info && "error" in info ? info.error : "not found"}`);
          thumb = info.thumb;
        } else {
          const info = infos.get(person.file);
          if (!info) throw new Error("no licence information");
          if ("error" in info) throw new Error(info.error);
          thumb = info.thumb;
          credit = info.credit;
        }
        const res = await get(thumb, {}, "image/*");
        image = await saveWebp(id, Buffer.from(await res.arrayBuffer()));
        if (prior) repaired++;
        else downloaded++;
        if ((downloaded + repaired) % 25 === 0) {
          console.log(`  ${downloaded + repaired} photos downloaded`);
          save();
        }
        await sleep(700);
      }
      const korean = e.korean ?? person.countries.map((q) => d.get(q)?.iso).find(Boolean) === "kr";
      // The niche's sport when Wikidata lists it too (a footballer who also lists cricket stays a footballer),
      // else the first sport Wikidata lists, else the niche's.
      const sports = person.sports.map((q) => SPORT[d.get(q)?.label ?? ""]).filter(Boolean);
      const sport = e.category === "athletes" ? ((e.sport && sports.includes(e.sport) ? e.sport : sports[0]) ?? e.sport ?? null) : null;
      const face: Face = {
        id,
        qid: person.qid,
        name: person.name,
        aliases: person.aliases,
        category: e.category,
        korean,
        image: image!,
        credit: credit!,
        region: regionFor(korean, person.countries.map((q) => d.get(q) ?? { iso: "", continents: [] })),
        country: person.countries.map((q) => d.get(q)?.iso).find(Boolean) ?? "",
        born: person.born,
        sport,
        fame: person.fame,
        ...FIXES[person.name],
        status: prior?.status ?? "unreviewed",
      };
      face.tags = tagsFor(person, e.category, face.sport, d);
      if (e.niches) face.niches = e.niches;
      out.push(face);
    } catch (err) {
      failures.push(`${e.key}: ${(err as Error).message}`);
    }
  }

  const unmapped = [...new Set(usable.filter((e) => e.category === "athletes").flatMap((e) => e.person.sports.map((q) => d.get(q)?.label ?? q)))].filter((l) => !SPORT[l]);
  if (unmapped.length) console.log(`Sports not in the SPORT map: ${unmapped.join(", ")}`);
  save();
  const per = new Map<string, number>();
  for (const f of out) per.set(f.category, (per.get(f.category) ?? 0) + 1);
  console.log(`\n${out.length} faces written to ${OUT_JSON} (${downloaded} new photos, ${repaired} repaired, ${converted} converted to WebP)`);
  console.log(`By category: ${[...per].map(([c, n]) => `${c} ${n}`).join(", ")}`);
  if (deferred) console.log(`${deferred} new people left for the next run (--max ${MAX_NEW}).`);
  if (minors) console.log(`${minors} imported people left out: under 18, or birth date too vague to tell.`);
  const licence = failures.filter((f) => f.includes("licence")).length;
  if (failures.length) {
    console.log(`\n${failures.length} skipped (${licence} for their photo's licence):`);
    console.log(`  ${failures.slice(0, 60).join("\n  ")}${failures.length > 60 ? `\n  … and ${failures.length - 60} more` : ""}`);
  }
}

main();
