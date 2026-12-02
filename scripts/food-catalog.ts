/*
 * Where Guess the Food's library comes from on Wikidata: for each category
 * (src/features/food/categories.ts), the classes whose kinds and subclasses
 * belong in it, how many to keep and how well known they must be.
 *
 * Every id is checked against its English label before an import runs, so a
 * typo can't pull the wrong things in.
 */

export type Ref = { qid: string; label: string };
export type Source = {
  /** Category id (src/features/food/categories.ts). */
  category: string;
  /** Things that are kinds (P31) or subclasses (P279) of these, at any depth. */
  roots: Ref[];
  /** At most this many, the best known first. */
  limit: number;
  /** Fewest Wikidata sitelinks (mostly language Wikipedias) to be considered. */
  minFame: number;
  /**
   * A catch-all ("Other dishes", fermented foods): only takes what no
   * specific category claimed, so wine goes to drinks rather than ferments.
   */
  fallback?: true;
};

const r = (qid: string, label: string): Ref => ({ qid, label });

/** In category order: an item found under several takes the first, catch-alls last. */
export const SOURCES: Source[] = [
  // Dishes
  { category: "noodles", roots: [r("Q192874", "noodle")], limit: 80, minFame: 4 },
  { category: "dumplings", roots: [r("Q1854639", "dumpling")], limit: 60, minFame: 4 },
  { category: "pasta", roots: [r("Q178", "pasta")], limit: 60, minFame: 6 },
  { category: "pizza", roots: [r("Q177", "pizza"), r("Q666242", "flatbread"), r("Q55642411", "tortilla")], limit: 50, minFame: 5 },
  { category: "sandwiches", roots: [r("Q28803", "sandwich"), r("Q1599125", "wrap"), r("Q191655", "taco")], limit: 60, minFame: 5 },
  { category: "soups", roots: [r("Q41415", "soup"), r("Q2920963", "stew")], limit: 110, minFame: 5 },
  { category: "curries", roots: [r("Q164606", "curry")], limit: 50, minFame: 4 },
  { category: "rice", roots: [r("Q1076874", "fried rice"), r("Q186817", "porridge"), r("Q15149436", "rice cake")], limit: 60, minFame: 4 },
  { category: "salads", roots: [r("Q9266", "salad")], limit: 50, minFame: 5 },
  { category: "grills", roots: [r("Q179010", "kebab"), r("Q17062980", "skewer"), r("Q213062", "steak")], limit: 50, minFame: 4 },
  { category: "breakfast", roots: [r("Q20129", "omelette")], limit: 30, minFame: 4 },
  { category: "mains", roots: [r("Q746549", "dish")], limit: 220, minFame: 8, fallback: true },
  // Snacks & bites
  { category: "street", roots: [r("Q1316209", "street food")], limit: 60, minFame: 4 },
  { category: "snack", roots: [r("Q749316", "snack"), r("Q856330", "cracker")], limit: 50, minFame: 5 },
  { category: "breads", roots: [r("Q7802", "bread"), r("Q13377687", "bun")], limit: 90, minFame: 6 },
  { category: "cheese", roots: [r("Q10943", "cheese")], limit: 70, minFame: 8 },
  { category: "charcuterie", roots: [r("Q131419", "sausage"), r("Q170486", "ham"), r("Q1753272", "dried meat")], limit: 60, minFame: 6 },
  { category: "pickles", roots: [r("Q1503784", "pickle"), r("Q6950796", "fermented food")], limit: 40, minFame: 5, fallback: true },
  // Desserts & sweets
  { category: "cakes", roots: [r("Q13276", "cake")], limit: 90, minFame: 6 },
  { category: "pastries", roots: [r("Q477248", "pastry"), r("Q13360264", "pie"), r("Q192783", "doughnut")], limit: 80, minFame: 6 },
  { category: "cookies", roots: [r("Q13266", "cookie"), r("Q13270", "biscuit")], limit: 50, minFame: 5 },
  { category: "frozen", roots: [r("Q13233", "ice cream"), r("Q866153", "frozen dessert")], limit: 30, minFame: 4 },
  { category: "candy", roots: [r("Q185583", "candy"), r("Q195", "chocolate"), r("Q5159627", "confectionery")], limit: 70, minFame: 6 },
  { category: "puddings", roots: [r("Q9053", "pudding"), r("Q44541", "pancake")], limit: 50, minFame: 5 },
  { category: "desserts", roots: [r("Q182940", "dessert")], limit: 80, minFame: 6, fallback: true },
  // Drinks
  { category: "tea", roots: [r("Q6097", "tea"), r("Q379932", "herbal tea")], limit: 40, minFame: 6 },
  { category: "coffee", roots: [r("Q8486", "coffee")], limit: 30, minFame: 5 },
  { category: "soft", roots: [r("Q147538", "soft drink"), r("Q8492", "juice"), r("Q20932605", "fruit juice")], limit: 30, minFame: 6 },
  { category: "cocktails", roots: [r("Q134768", "cocktail"), r("Q3246609", "mixed drink")], limit: 50, minFame: 8 },
  { category: "spirits", roots: [r("Q56139", "liquor"), r("Q178780", "liqueur"), r("Q44", "beer"), r("Q282", "wine")], limit: 60, minFame: 12 },
  { category: "drinks", roots: [r("Q40050", "drink")], limit: 50, minFame: 10, fallback: true },
  // Fruits
  { category: "citrus", roots: [r("Q2574750", "citrus fruit")], limit: 25, minFame: 10 },
  { category: "berries", roots: [r("Q16128920", "berry")], limit: 30, minFame: 10 },
  { category: "tropical", roots: [r("Q844144", "tropical fruit")], limit: 40, minFame: 8 },
  { category: "nuts", roots: [r("Q3320037", "nut")], limit: 30, minFame: 10 },
  { category: "fruit", roots: [r("Q3314483", "fruit"), r("Q234901", "dried fruit")], limit: 80, minFame: 12, fallback: true },
  // Vegetables & herbs
  { category: "leafy", roots: [r("Q20134", "leaf vegetable")], limit: 40, minFame: 8 },
  { category: "roots", roots: [r("Q20136", "root vegetable")], limit: 30, minFame: 8 },
  { category: "mushrooms", roots: [r("Q654236", "edible mushroom")], limit: 30, minFame: 15 },
  { category: "herbs", roots: [r("Q207123", "herb"), r("Q120105676", "culinary herb")], limit: 40, minFame: 15 },
  { category: "beans", roots: [r("Q379813", "bean")], limit: 25, minFame: 8 },
  { category: "vegetables", roots: [r("Q11004", "vegetable"), r("Q165199", "chili pepper"), r("Q796185", "edible seaweed")], limit: 70, minFame: 10, fallback: true },
  // Spices, sauces & ingredients
  { category: "spices", roots: [r("Q42527", "spice"), r("Q1521067", "spice mix")], limit: 60, minFame: 10 },
  { category: "sauces", roots: [r("Q178359", "sauce"), r("Q2596997", "condiment"), r("Q2046560", "dip"), r("Q1472481", "spread")], limit: 90, minFame: 6 },
  { category: "ingredients", roots: [r("Q177378", "tofu"), r("Q185217", "dairy product"), r("Q25403900", "food ingredient")], limit: 50, minFame: 10, fallback: true },
  // Seafood & meat cuts
  { category: "fish", roots: [r("Q600396", "fish as food")], limit: 40, minFame: 10 },
  { category: "shellfish", roots: [r("Q6501235", "shellfish"), r("Q192935", "seafood")], limit: 40, minFame: 8 },
  { category: "cuts", roots: [r("Q2051651", "cut of beef"), r("Q157484", "offal")], limit: 40, minFame: 6 },
];

/** Never in the library: brands and products (they belong to a Brand section), cuisines and cooking methods. */
export const EXCLUDED_KINDS: Ref[] = [
  r("Q431289", "brand"),
  r("Q1778821", "cuisine"),
  r("Q1039303", "food preparation technique"),
  r("Q5", "human"),
];

/** Languages whose names for a dish are accepted as answers, besides English (labels and aliases). */
export const NAME_LANGUAGES = ["it", "es", "fr", "de", "pt", "nl", "tr", "pl", "el", "id", "ms", "vi", "tl", "ko", "ja", "zh", "th", "hi"];

export const IMPORT_FILE = "src/features/food/foods.json";
