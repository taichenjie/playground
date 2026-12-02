/*
 * Every country in Guess the Country: the answer's name, the other names
 * players may type, its continent and whether it's one of the well-known
 * countries that Normal, Easy and the Daily Ten use. The rest only appear in
 * the "Geography nerd" level.
 *
 * Ids are ISO 3166-1 alpha-2 codes (Kosovo uses the common "XK"). The photo
 * builder (scripts/build-countries.ts) finds each country on Wikidata by its
 * code and warns if the continent here doesn't match Wikidata's.
 *
 * Pure data: imported by the browser, the server and the scripts.
 */

export type Continent = "europe" | "asia" | "africa" | "north-america" | "south-america" | "oceania";

export type Country = {
  /** ISO 3166-1 alpha-2, upper case. */
  id: string;
  name: string;
  /** Other accepted answers: short forms, older names and common English names. */
  aliases: string[];
  continent: Continent;
  /** One of the ~50 best-known countries: played in Easy, Normal and the Daily Ten. */
  known: boolean;
  /** Wikidata item, only where the ISO code can't find it. */
  qid?: string;
};

/** The well-known countries (exactly 50): recognisable to most players from a landmark, dish or flag. */
export const KNOWN = new Set([
  // Americas
  "US", "CA", "MX", "BR", "AR", "PE", "CL", "CO", "CU", "JM",
  // Europe
  "GB", "IE", "FR", "ES", "PT", "IT", "DE", "NL", "BE", "CH", "AT", "SE", "NO", "DK", "FI", "IS", "PL", "CZ", "GR", "TR", "RU", "UA", "HR",
  // Africa
  "EG", "MA", "ZA", "KE", "NG",
  // Asia
  "SA", "AE", "IN", "CN", "JP", "KR", "TH", "VN", "ID", "PH",
  // Oceania
  "AU", "NZ",
]);

type Row = [id: string, name: string, continent: Continent, aliases?: string[], qid?: string];

const ROWS: Row[] = [
  // Europe
  ["AL", "Albania", "europe"],
  ["AD", "Andorra", "europe"],
  ["AT", "Austria", "europe"],
  ["BY", "Belarus", "europe"],
  ["BE", "Belgium", "europe"],
  ["BA", "Bosnia and Herzegovina", "europe", ["Bosnia", "Bosnia-Herzegovina", "BiH"]],
  ["BG", "Bulgaria", "europe"],
  ["HR", "Croatia", "europe", ["Hrvatska"]],
  ["CY", "Cyprus", "europe"],
  ["CZ", "Czechia", "europe", ["Czech Republic", "Czech"]],
  ["DK", "Denmark", "europe"],
  ["EE", "Estonia", "europe"],
  ["FI", "Finland", "europe"],
  ["FR", "France", "europe"],
  ["DE", "Germany", "europe", ["Deutschland"]],
  ["GR", "Greece", "europe", ["Hellas"]],
  ["HU", "Hungary", "europe"],
  ["IS", "Iceland", "europe"],
  ["IE", "Ireland", "europe", ["Republic of Ireland", "Eire"]],
  ["IT", "Italy", "europe", ["Italia"]],
  ["XK", "Kosovo", "europe", [], "Q1246"],
  ["LV", "Latvia", "europe"],
  ["LI", "Liechtenstein", "europe"],
  ["LT", "Lithuania", "europe"],
  ["LU", "Luxembourg", "europe"],
  ["MT", "Malta", "europe"],
  ["MD", "Moldova", "europe"],
  ["MC", "Monaco", "europe"],
  ["ME", "Montenegro", "europe"],
  ["NL", "Netherlands", "europe", ["Holland", "The Netherlands"]],
  ["MK", "North Macedonia", "europe", ["Macedonia"]],
  ["NO", "Norway", "europe"],
  ["PL", "Poland", "europe"],
  ["PT", "Portugal", "europe"],
  ["RO", "Romania", "europe"],
  ["RU", "Russia", "europe", ["Russian Federation"]],
  ["SM", "San Marino", "europe"],
  ["RS", "Serbia", "europe"],
  ["SK", "Slovakia", "europe"],
  ["SI", "Slovenia", "europe"],
  ["ES", "Spain", "europe", ["España"]],
  ["SE", "Sweden", "europe"],
  ["CH", "Switzerland", "europe"],
  ["TR", "Turkey", "europe", ["Türkiye"]],
  ["UA", "Ukraine", "europe"],
  ["GB", "United Kingdom", "europe", ["UK", "Britain", "Great Britain", "England"]],
  ["VA", "Vatican City", "europe", ["Vatican", "Holy See"], "Q237"],

  // Asia
  ["AF", "Afghanistan", "asia"],
  ["AM", "Armenia", "asia"],
  ["AZ", "Azerbaijan", "asia"],
  ["BH", "Bahrain", "asia"],
  ["BD", "Bangladesh", "asia"],
  ["BT", "Bhutan", "asia"],
  ["BN", "Brunei", "asia", ["Brunei Darussalam"]],
  ["KH", "Cambodia", "asia"],
  ["CN", "China", "asia", ["PRC", "People's Republic of China"]],
  ["GE", "Georgia", "asia"],
  ["IN", "India", "asia", ["Bharat"]],
  ["ID", "Indonesia", "asia"],
  ["IR", "Iran", "asia", ["Persia"]],
  ["IQ", "Iraq", "asia"],
  ["IL", "Israel", "asia"],
  ["JP", "Japan", "asia", ["Nippon"]],
  ["JO", "Jordan", "asia"],
  ["KZ", "Kazakhstan", "asia"],
  ["KW", "Kuwait", "asia"],
  ["KG", "Kyrgyzstan", "asia", ["Kyrgyz Republic"]],
  ["LA", "Laos", "asia", ["Lao"]],
  ["LB", "Lebanon", "asia"],
  ["MY", "Malaysia", "asia"],
  ["MV", "Maldives", "asia"],
  ["MN", "Mongolia", "asia"],
  ["MM", "Myanmar", "asia", ["Burma"]],
  ["NP", "Nepal", "asia"],
  ["KP", "North Korea", "asia", ["DPRK"]],
  ["OM", "Oman", "asia"],
  ["PK", "Pakistan", "asia"],
  ["PS", "Palestine", "asia", ["State of Palestine"], "Q219060"],
  ["PH", "Philippines", "asia", ["The Philippines"]],
  ["QA", "Qatar", "asia"],
  ["SA", "Saudi Arabia", "asia", ["KSA"]],
  ["SG", "Singapore", "asia"],
  ["KR", "South Korea", "asia", ["Korea", "Republic of Korea"]],
  ["LK", "Sri Lanka", "asia", ["Ceylon"]],
  ["SY", "Syria", "asia"],
  ["TW", "Taiwan", "asia", [], "Q865"],
  ["TJ", "Tajikistan", "asia"],
  ["TH", "Thailand", "asia", ["Siam"]],
  ["TL", "Timor-Leste", "asia", ["East Timor"]],
  ["TM", "Turkmenistan", "asia"],
  ["AE", "United Arab Emirates", "asia", ["UAE", "Emirates"]],
  ["UZ", "Uzbekistan", "asia"],
  ["VN", "Vietnam", "asia", ["Viet Nam"]],
  ["YE", "Yemen", "asia"],

  // Africa
  ["DZ", "Algeria", "africa"],
  ["AO", "Angola", "africa"],
  ["BJ", "Benin", "africa"],
  ["BW", "Botswana", "africa"],
  ["BF", "Burkina Faso", "africa"],
  ["BI", "Burundi", "africa"],
  ["CV", "Cape Verde", "africa", ["Cabo Verde"]],
  ["CM", "Cameroon", "africa"],
  ["CF", "Central African Republic", "africa", ["CAR"]],
  ["TD", "Chad", "africa"],
  ["KM", "Comoros", "africa"],
  ["CG", "Republic of the Congo", "africa", ["Congo", "Congo-Brazzaville", "Congo Brazzaville"]],
  ["CD", "DR Congo", "africa", ["Congo", "Democratic Republic of the Congo", "DRC", "Congo-Kinshasa", "Congo Kinshasa"]],
  ["CI", "Ivory Coast", "africa", ["Côte d'Ivoire", "Cote d'Ivoire"]],
  ["DJ", "Djibouti", "africa"],
  ["EG", "Egypt", "africa"],
  ["GQ", "Equatorial Guinea", "africa"],
  ["ER", "Eritrea", "africa"],
  ["SZ", "Eswatini", "africa", ["Swaziland"]],
  ["ET", "Ethiopia", "africa"],
  ["GA", "Gabon", "africa"],
  ["GM", "Gambia", "africa", ["The Gambia"]],
  ["GH", "Ghana", "africa"],
  ["GN", "Guinea", "africa"],
  ["GW", "Guinea-Bissau", "africa"],
  ["KE", "Kenya", "africa"],
  ["LS", "Lesotho", "africa"],
  ["LR", "Liberia", "africa"],
  ["LY", "Libya", "africa"],
  ["MG", "Madagascar", "africa"],
  ["MW", "Malawi", "africa"],
  ["ML", "Mali", "africa"],
  ["MR", "Mauritania", "africa"],
  ["MU", "Mauritius", "africa"],
  ["MA", "Morocco", "africa"],
  ["MZ", "Mozambique", "africa"],
  ["NA", "Namibia", "africa"],
  ["NE", "Niger", "africa"],
  ["NG", "Nigeria", "africa"],
  ["RW", "Rwanda", "africa"],
  ["ST", "São Tomé and Príncipe", "africa", ["Sao Tome", "São Tomé"]],
  ["SN", "Senegal", "africa"],
  ["SC", "Seychelles", "africa"],
  ["SL", "Sierra Leone", "africa"],
  ["SO", "Somalia", "africa"],
  ["ZA", "South Africa", "africa", ["RSA"]],
  ["SS", "South Sudan", "africa"],
  ["SD", "Sudan", "africa"],
  ["TZ", "Tanzania", "africa"],
  ["TG", "Togo", "africa"],
  ["TN", "Tunisia", "africa"],
  ["UG", "Uganda", "africa"],
  ["ZM", "Zambia", "africa"],
  ["ZW", "Zimbabwe", "africa"],

  // North America, Central America and the Caribbean
  ["AG", "Antigua and Barbuda", "north-america", ["Antigua"]],
  ["BS", "Bahamas", "north-america", ["The Bahamas"]],
  ["BB", "Barbados", "north-america"],
  ["BZ", "Belize", "north-america"],
  ["CA", "Canada", "north-america"],
  ["CR", "Costa Rica", "north-america"],
  ["CU", "Cuba", "north-america"],
  ["DM", "Dominica", "north-america"],
  ["DO", "Dominican Republic", "north-america"],
  ["SV", "El Salvador", "north-america"],
  ["GD", "Grenada", "north-america"],
  ["GT", "Guatemala", "north-america"],
  ["HT", "Haiti", "north-america"],
  ["HN", "Honduras", "north-america"],
  ["JM", "Jamaica", "north-america"],
  ["MX", "Mexico", "north-america", ["México"]],
  ["NI", "Nicaragua", "north-america"],
  ["PA", "Panama", "north-america"],
  ["KN", "Saint Kitts and Nevis", "north-america", ["St Kitts and Nevis", "St Kitts"]],
  ["LC", "Saint Lucia", "north-america", ["St Lucia"]],
  ["VC", "Saint Vincent and the Grenadines", "north-america", ["St Vincent", "Saint Vincent"]],
  ["TT", "Trinidad and Tobago", "north-america", ["Trinidad"]],
  ["US", "United States", "north-america", ["USA", "US", "America", "United States of America"]],

  // South America
  ["AR", "Argentina", "south-america"],
  ["BO", "Bolivia", "south-america"],
  ["BR", "Brazil", "south-america", ["Brasil"]],
  ["CL", "Chile", "south-america"],
  ["CO", "Colombia", "south-america"],
  ["EC", "Ecuador", "south-america"],
  ["GY", "Guyana", "south-america"],
  ["PY", "Paraguay", "south-america"],
  ["PE", "Peru", "south-america"],
  ["SR", "Suriname", "south-america"],
  ["UY", "Uruguay", "south-america"],
  ["VE", "Venezuela", "south-america"],

  // Oceania
  ["AU", "Australia", "oceania"],
  ["FJ", "Fiji", "oceania"],
  ["KI", "Kiribati", "oceania"],
  ["MH", "Marshall Islands", "oceania"],
  ["FM", "Micronesia", "oceania", ["Federated States of Micronesia"]],
  ["NR", "Nauru", "oceania"],
  ["NZ", "New Zealand", "oceania", ["Aotearoa"]],
  ["PW", "Palau", "oceania"],
  ["PG", "Papua New Guinea", "oceania", ["PNG"]],
  ["WS", "Samoa", "oceania"],
  ["SB", "Solomon Islands", "oceania"],
  ["TO", "Tonga", "oceania"],
  ["TV", "Tuvalu", "oceania"],
  ["VU", "Vanuatu", "oceania"],
];

export const COUNTRIES: Country[] = ROWS.map(([id, name, continent, aliases = [], qid]) => ({ id, name, aliases, continent, known: KNOWN.has(id), ...(qid ? { qid } : {}) }));

export const countryById = (id: string) => COUNTRIES.find((c) => c.id === id) ?? null;
