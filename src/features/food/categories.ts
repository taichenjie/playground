/*
 * Guess the Food's filters: eight type themes, each opening to its
 * categories, and the cuisine filter.
 *
 * Cuisine is only ever a filter. The game never asks, shows or hints where a
 * dish comes from or where it's served: a dish's tag (shown with a hint and
 * after the answer) is its category alone. Only clearly owned, globally known
 * cuisines are offered; a dish two countries share or dispute only gets the
 * broad region (Asian, Southeast Asian, European), never one country.
 *
 * Pure data: imported by the browser, the server and the scripts.
 */

import type { FacetOption, ThemeSetup } from "../guess/setups.ts";

export type FoodCategory = FacetOption & {
  /** The type theme it belongs to. */
  theme: string;
  /** One item of it, for the tag: "Noodle dish", "Dessert". */
  one: string;
};

/** The type themes, in picker order. */
export const FOOD_THEMES: Omit<ThemeSetup, "facet" | "values">[] = [
  { id: "dishes", label: "Dishes", icon: "🍲" },
  { id: "snacks", label: "Snacks & bites", icon: "🥨" },
  { id: "sweets", label: "Desserts & sweets", icon: "🍰" },
  { id: "drinks", label: "Drinks", icon: "🧋" },
  { id: "fruits", label: "Fruits", icon: "🍓" },
  { id: "veg", label: "Vegetables & herbs", icon: "🥬" },
  { id: "pantry", label: "Spices, sauces & ingredients", icon: "🧂" },
  { id: "meat", label: "Seafood & meat cuts", icon: "🦐" },
];

/** Categories in import order: an item that fits several takes the first. */
export const FOOD_CATEGORIES: FoodCategory[] = [
  // Dishes
  { id: "noodles", label: "Noodles", theme: "dishes", one: "Noodle dish" },
  { id: "dumplings", label: "Dumplings", theme: "dishes", one: "Dumplings" },
  { id: "pasta", label: "Pasta", theme: "dishes", one: "Pasta" },
  { id: "pizza", label: "Pizza & flatbreads", theme: "dishes", one: "Pizza or flatbread" },
  { id: "sandwiches", label: "Sandwiches & wraps", theme: "dishes", one: "Sandwich or wrap" },
  { id: "soups", label: "Soups & stews", theme: "dishes", one: "Soup or stew" },
  { id: "curries", label: "Curries", theme: "dishes", one: "Curry" },
  { id: "rice", label: "Rice & grains", theme: "dishes", one: "Rice or grain dish" },
  { id: "salads", label: "Salads", theme: "dishes", one: "Salad" },
  { id: "grills", label: "Grills & skewers", theme: "dishes", one: "Grilled dish" },
  { id: "breakfast", label: "Breakfast & eggs", theme: "dishes", one: "Breakfast dish" },
  { id: "mains", label: "Other dishes", theme: "dishes", one: "Dish" },
  // Snacks & bites
  { id: "street", label: "Street food", theme: "snacks", one: "Street food" },
  { id: "snack", label: "Savoury snacks", theme: "snacks", one: "Snack" },
  { id: "breads", label: "Breads & buns", theme: "snacks", one: "Bread" },
  { id: "cheese", label: "Cheese", theme: "snacks", one: "Cheese" },
  { id: "charcuterie", label: "Sausages & cured meats", theme: "snacks", one: "Sausage or cured meat" },
  { id: "pickles", label: "Pickles & ferments", theme: "snacks", one: "Pickle or ferment" },
  // Desserts & sweets
  { id: "cakes", label: "Cakes", theme: "sweets", one: "Cake" },
  { id: "pastries", label: "Pastries & pies", theme: "sweets", one: "Pastry" },
  { id: "cookies", label: "Cookies & biscuits", theme: "sweets", one: "Cookie or biscuit" },
  { id: "frozen", label: "Ice cream & frozen", theme: "sweets", one: "Frozen dessert" },
  { id: "candy", label: "Sweets & chocolate", theme: "sweets", one: "Sweet" },
  { id: "puddings", label: "Puddings & pancakes", theme: "sweets", one: "Pudding or pancake" },
  { id: "desserts", label: "Other desserts", theme: "sweets", one: "Dessert" },
  // Drinks
  { id: "tea", label: "Tea", theme: "drinks", one: "Tea drink" },
  { id: "coffee", label: "Coffee", theme: "drinks", one: "Coffee drink" },
  { id: "soft", label: "Soft drinks & juices", theme: "drinks", one: "Soft drink" },
  { id: "cocktails", label: "Cocktails", theme: "drinks", one: "Cocktail" },
  { id: "spirits", label: "Beer, wine & spirits", theme: "drinks", one: "Alcoholic drink" },
  { id: "drinks", label: "Other drinks", theme: "drinks", one: "Drink" },
  // Fruits
  { id: "citrus", label: "Citrus", theme: "fruits", one: "Citrus fruit" },
  { id: "berries", label: "Berries", theme: "fruits", one: "Berry" },
  { id: "tropical", label: "Tropical fruit", theme: "fruits", one: "Tropical fruit" },
  { id: "nuts", label: "Nuts & seeds", theme: "fruits", one: "Nut or seed" },
  { id: "fruit", label: "Other fruit", theme: "fruits", one: "Fruit" },
  // Vegetables & herbs
  { id: "leafy", label: "Leafy greens", theme: "veg", one: "Leafy green" },
  { id: "roots", label: "Roots & tubers", theme: "veg", one: "Root vegetable" },
  { id: "mushrooms", label: "Mushrooms", theme: "veg", one: "Mushroom" },
  { id: "herbs", label: "Herbs", theme: "veg", one: "Herb" },
  { id: "beans", label: "Beans & pulses", theme: "veg", one: "Bean or pulse" },
  { id: "vegetables", label: "Other vegetables", theme: "veg", one: "Vegetable" },
  // Spices, sauces & ingredients
  { id: "spices", label: "Spices", theme: "pantry", one: "Spice" },
  { id: "sauces", label: "Sauces & condiments", theme: "pantry", one: "Sauce or condiment" },
  { id: "ingredients", label: "Staples & ingredients", theme: "pantry", one: "Ingredient" },
  // Seafood & meat cuts
  { id: "fish", label: "Fish", theme: "meat", one: "Fish" },
  { id: "shellfish", label: "Shellfish & seafood", theme: "meat", one: "Seafood" },
  { id: "cuts", label: "Meat cuts", theme: "meat", one: "Cut of meat" },
];

export const categoryOf = (id: string | undefined) => FOOD_CATEGORIES.find((c) => c.id === id);

/** Themes as the picker takes them: each opens to its categories. */
export const PICKER_THEMES: ThemeSetup[] = FOOD_THEMES.map((t) => ({
  ...t,
  facet: "category",
  values: FOOD_CATEGORIES.filter((c) => c.theme === t.id).map((c) => c.id),
}));

/**
 * Cuisines a player can filter by. Country cuisines are given only to a dish
 * with a single, undisputed origin; the regions also take shared dishes whose
 * origins all lie in that region. A Thai dish is also Southeast Asian and
 * Asian; an Italian one is also European.
 */
export const CUISINES: FacetOption[] = [
  { id: "asian", label: "Asian", note: "East, South and Southeast Asia" },
  { id: "southeast-asian", label: "Southeast Asian" },
  { id: "european", label: "European" },
  { id: "chinese", label: "Chinese" },
  { id: "japanese", label: "Japanese" },
  { id: "korean", label: "Korean" },
  { id: "indian", label: "Indian" },
  { id: "thai", label: "Thai" },
  { id: "vietnamese", label: "Vietnamese" },
  { id: "italian", label: "Italian" },
  { id: "british", label: "British" },
  { id: "american", label: "American" },
  { id: "mexican", label: "Mexican" },
];

/** The tag a hint gives and the reveal shows: the category only, never a cuisine or place. */
export const foodTag = (category: string | undefined) => categoryOf(category)?.one ?? "Food";
