/*
 * Phase B people import: whole niches pulled from Wikidata instead of hand
 * lists. Each niche is one query (everyone who played in a league, every
 * member of a K-pop group, every singer from Japan…), ranked by fame (the
 * number of language Wikipedias with an article on them) and cut at a
 * minimum fame and a maximum count.
 *
 * `npm run people:import` runs these and writes scripts/people-import.json;
 * `npm run faces` then fetches the photos and filter tags for everyone in it.
 * Every id is checked against Wikidata's own label when the import runs, so
 * a wrong id stops the import instead of pulling the wrong people.
 *
 * Public figures only: everyone here has Wikipedia articles in several
 * languages. Minors, people without a known birth date and adult-film
 * performers are always left out (see EXCLUDED_JOBS and import-people.ts).
 *
 * Append freely. Earlier niches win when a person is in several, so a
 * footballer who also sings stays an athlete.
 */

import type { Category } from "./faces-roster.ts";

/** Where `npm run people:import` writes the people it found, for `npm run faces`. */
export const IMPORT_FILE = "scripts/people-import.json";

/** One imported person. `sport` is the niche's sport, used when Wikidata's own is missing. */
export type Imported = { qid: string; name: string; category: Category; fame: number; niches: string[]; sport?: string };

/** A Wikidata item and its English label, as a check that the id is the one meant. */
export type Ref = { qid: string; label: string };
const ref = (qid: string, label: string): Ref => ({ qid, label });

export type Niche = {
  id: string;
  category: Category;
  /**
   * league: played for a club in this league (club's P118)
   * team:   played for this team (P54)
   * sport:  athlete in this sport (P641)
   * job:    has this occupation (P106), optionally limited to citizens of `countries`
   * genre-groups: member (P463) of a group of this genre (K-pop groups…)
   */
  by: "league" | "team" | "sport" | "job" | "genre-groups";
  of: Ref;
  /** Citizenship (P27), any of these. */
  countries?: Ref[];
  /** Team and league niches: only spells that ended in this year or later (or haven't ended). */
  since?: number;
  /** Minimum number of language Wikipedias. */
  minFame: number;
  /** Most people to take, best known first. */
  limit: number;
  /** Leave out anyone who also has one of these occupations (YouTubers famous for something else). */
  notJobs?: Ref[];
  /** Leave out anyone with a sport on Wikidata (Olympic divers and judoka with a YouTube channel). */
  noSport?: boolean;
  /** Sport to file athletes under when Wikidata's own sport is missing or unmapped. */
  sport?: string;
};

/* ---------- Ids used below ---------- */

const C = {
  us: ref("Q30", "United States"),
  uk: ref("Q145", "United Kingdom"),
  kr: ref("Q884", "South Korea"),
  jp: ref("Q17", "Japan"),
  in: ref("Q668", "India"),
  cn: ref("Q148", "People's Republic of China"),
  tw: ref("Q865", "Taiwan"),
  hk: ref("Q8646", "Hong Kong"),
  th: ref("Q869", "Thailand"),
  ph: ref("Q928", "Philippines"),
  id: ref("Q252", "Indonesia"),
  ca: ref("Q16", "Canada"),
  au: ref("Q408", "Australia"),
  ie: ref("Q27", "Ireland"),
  mx: ref("Q96", "Mexico"),
  br: ref("Q155", "Brazil"),
  ar: ref("Q414", "Argentina"),
  co: ref("Q739", "Colombia"),
  pr: ref("Q1183", "Puerto Rico"),
  es: ref("Q29", "Spain"),
  fr: ref("Q142", "France"),
  de: ref("Q183", "Germany"),
  it: ref("Q38", "Italy"),
  nl: ref("Q55", "Netherlands"),
  se: ref("Q34", "Sweden"),
  ng: ref("Q1033", "Nigeria"),
  za: ref("Q258", "South Africa"),
  tr: ref("Q43", "Turkey"),
};

const JOB = {
  singer: ref("Q177220", "singer"),
  rapper: ref("Q2252262", "rapper"),
  actor: ref("Q33999", "actor"),
  filmActor: ref("Q10800557", "film actor"),
  tvActor: ref("Q10798782", "television actor"),
  comedian: ref("Q245068", "comedian"),
  presenter: ref("Q947873", "television presenter"),
  youtuber: ref("Q17125263", "YouTuber"),
  streamer: ref("Q50279140", "Twitch streamer"),
  musician: ref("Q639669", "musician"),
  politician: ref("Q82955", "politician"),
  businessperson: ref("Q43845", "businessperson"),
  writer: ref("Q36180", "writer"),
  novelist: ref("Q6625963", "novelist"),
  psychologist: ref("Q212980", "psychologist"),
  monarch: ref("Q116", "monarch"),
};

/** Occupations that keep someone out of every Guess section. */
export const EXCLUDED_JOBS: Ref[] = [
  ref("Q488111", "pornographic film actor"),
  ref("Q1079215", "AV actress"),
  ref("Q3286043", "erotic photography model"),
];

/* ---------- Niches ---------- */

const league = (id: string, of: Ref, minFame: number, limit: number, sport: string, since = 2000): Niche => ({
  id,
  category: "athletes",
  by: "league",
  of,
  since,
  minFame,
  limit,
  sport,
});
/** Kings, writers and actors who once played a sport: famous, but not for the sport. */
const NOT_ATHLETES = (): Ref[] => [JOB.politician, JOB.monarch, JOB.writer, JOB.novelist, JOB.actor, JOB.filmActor, JOB.singer, JOB.musician, JOB.businessperson];
const sport = (id: string, of: Ref, minFame: number, limit: number, label: string): Niche => ({
  id,
  category: "athletes",
  by: "sport",
  of,
  minFame,
  limit,
  sport: label,
  notJobs: NOT_ATHLETES(),
});
/** Singers and actors who became presidents or royals (Eva Perón) belong elsewhere. */
const job = (id: string, category: Category, of: Ref, countries: Ref[] | undefined, minFame: number, limit: number): Niche => ({
  id,
  category,
  by: "job",
  of,
  countries,
  minFame,
  limit,
  notJobs: [JOB.politician, JOB.monarch],
});

const LATAM = [C.mx, C.br, C.ar, C.co, C.pr];
const EUROPE = [C.es, C.fr, C.de, C.it, C.nl, C.se, C.tr];
const ASIA = [C.cn, C.tw, C.hk, C.th, C.ph, C.id];

export const NICHES: Niche[] = [
  /* Athletes: target ~3,000 playable after licence and photo checks. */
  league("premier-league", ref("Q9448", "Premier League"), 25, 600, "Football"),
  league("la-liga", ref("Q324867", "La Liga"), 25, 450, "Football"),
  league("serie-a", ref("Q15804", "Serie A"), 25, 400, "Football"),
  league("bundesliga", ref("Q82595", "Bundesliga"), 25, 400, "Football"),
  league("ligue-1", ref("Q13394", "Ligue 1"), 25, 300, "Football"),
  league("mls", ref("Q18543", "Major League Soccer"), 20, 150, "Football"),
  league("saudi-pro-league", ref("Q255633", "Saudi Pro League"), 25, 100, "Football", 2015),
  league("k-league", ref("Q2386334", "K League 1"), 10, 150, "Football"),
  league("j-league", ref("Q276445", "J1 League"), 12, 150, "Football"),
  league("eredivisie", ref("Q167541", "Eredivisie"), 25, 150, "Football"),
  league("primeira-liga", ref("Q182994", "Primeira Liga"), 25, 150, "Football"),
  league("liga-mx", ref("Q764690", "Liga MX"), 20, 120, "Football"),
  league("brasileirao", ref("Q206813", "Campeonato Brasileiro Série A"), 25, 150, "Football"),
  league("nba", ref("Q155223", "National Basketball Association"), 20, 500, "Basketball", 1990),
  league("wnba", ref("Q2593221", "Women's National Basketball Association"), 8, 80, "Basketball"),
  league("nfl", ref("Q1215884", "National Football League"), 10, 250, "American football"),
  league("mlb", ref("Q1163715", "Major League Baseball"), 12, 250, "Baseball"),
  league("nhl", ref("Q1215892", "National Hockey League"), 15, 200, "Ice hockey"),
  sport("tennis", ref("Q847", "tennis"), 25, 250, "Tennis"),
  sport("formula-one", ref("Q1968", "Formula One"), 20, 120, "Motor racing"),
  // No golf niche: most golfers lack a sport on Wikidata, so it pulled footballers and tennis players who golf.
  sport("boxing", ref("Q32112", "boxing"), 25, 100, "Combat sports"),
  sport("mma", ref("Q114466", "mixed martial arts"), 20, 100, "Combat sports"),
  sport("cricket", ref("Q5375", "cricket"), 15, 150, "Cricket"),
  sport("athletics", ref("Q542", "athletics"), 30, 150, "Athletics"),
  sport("swimming", ref("Q31920", "competitive swimming"), 30, 80, "Swimming"),
  sport("gymnastics", ref("Q326827", "artistic gymnastics"), 25, 60, "Gymnastics"),
  sport("cycling", ref("Q3609", "road bicycle racing"), 25, 60, "Cycling"),
  sport("figure-skating", ref("Q38108", "figure skating"), 25, 60, "Skating"),
  sport("badminton", ref("Q7291", "badminton"), 20, 60, "Badminton"),
  sport("table-tennis", ref("Q3930", "table tennis"), 20, 40, "Table tennis"),
  sport("volleyball", ref("Q1734", "volleyball"), 20, 40, "Volleyball"),
  sport("rugby", ref("Q5849", "rugby union"), 20, 60, "Rugby"),

  /* Celebrities: target ~2,000 playable. K-pop group members first, so they carry their group. */
  { id: "k-pop-groups", category: "singers", by: "genre-groups", of: ref("Q213665", "K-pop"), minFame: 12, limit: 450 },
  { id: "j-pop-groups", category: "singers", by: "genre-groups", of: ref("Q131578", "J-pop"), minFame: 15, limit: 80 },
  job("singers-us", "singers", JOB.singer, [C.us], 40, 300),
  job("rappers-us", "singers", JOB.rapper, [C.us], 30, 120),
  job("singers-uk", "singers", JOB.singer, [C.uk, C.ie], 35, 150),
  job("singers-korea", "singers", JOB.singer, [C.kr], 20, 150),
  job("singers-japan", "singers", JOB.singer, [C.jp], 25, 100),
  job("singers-latam", "singers", JOB.singer, LATAM, 30, 150),
  job("singers-europe", "singers", JOB.singer, EUROPE, 40, 120),
  job("singers-asia", "singers", JOB.singer, ASIA, 25, 100),
  job("singers-india", "singers", JOB.singer, [C.in], 25, 60),
  job("singers-anglo", "singers", JOB.singer, [C.ca, C.au], 30, 80),
  job("actors-us", "actors", JOB.filmActor, [C.us], 50, 350),
  job("actors-uk", "actors", JOB.filmActor, [C.uk, C.ie], 40, 150),
  job("actors-korea", "actors", JOB.tvActor, [C.kr], 15, 200),
  job("actors-japan", "actors", JOB.actor, [C.jp], 25, 80),
  job("actors-india", "actors", JOB.filmActor, [C.in], 30, 120),
  job("actors-asia", "actors", JOB.filmActor, ASIA, 25, 120),
  job("actors-latam", "actors", JOB.actor, LATAM, 30, 100),
  job("actors-europe", "actors", JOB.filmActor, EUROPE, 40, 120),
  job("actors-anglo", "actors", JOB.actor, [C.ca, C.au], 35, 80),
  job("comedians", "comedians", JOB.comedian, [C.us, C.uk, C.ca, C.au, C.ie], 25, 150),
  { ...job("presenters", "comedians", JOB.presenter, [C.us, C.uk, C.kr], 25, 120), notJobs: [JOB.politician, JOB.monarch, JOB.businessperson] },

  /* YouTubers: their own section. People famous for something else (actors, singers, athletes) are left out. */
  {
    id: "youtubers",
    category: "creators",
    by: "job",
    of: JOB.youtuber,
    minFame: 5,
    limit: 400,
    notJobs: [JOB.actor, JOB.filmActor, JOB.tvActor, JOB.singer, JOB.musician, JOB.politician, JOB.presenter, JOB.writer, JOB.novelist, JOB.psychologist],
    noSport: true,
  },
  {
    id: "streamers",
    category: "creators",
    by: "job",
    of: JOB.streamer,
    minFame: 4,
    limit: 100,
    notJobs: [JOB.actor, JOB.filmActor, JOB.singer, JOB.musician, JOB.politician, JOB.writer, JOB.novelist],
    noSport: true,
  },
];
