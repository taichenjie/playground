/*
 * Guess the Object's 36 categories in 6 themes (cj, 2026-12-02). Niche
 * groups fold into a parent: restaurant items live in Kitchen, barber and
 * salon things in Bathroom & beauty, hotel items in Home & furniture.
 *
 * Pure data: imported by the browser, the server and the photo builder.
 */

export const CATEGORIES = [
  { id: "kitchen", label: "Kitchen & cooking", note: "Restaurant kit too" },
  { id: "bathroom", label: "Bathroom & beauty", note: "Barber and salon too" },
  { id: "home", label: "Home & furniture", note: "Hotel items too" },
  { id: "cleaning", label: "Cleaning & laundry" },
  { id: "baby", label: "Baby & nursery" },
  { id: "pets", label: "Pets" },
  { id: "gardening", label: "Gardening & plants" },
  { id: "clothing", label: "Clothing & accessories" },

  { id: "school", label: "School & office" },
  { id: "tools", label: "Tools", note: "Car, garden and workshop" },
  { id: "building", label: "Building & DIY" },
  { id: "electrical", label: "Electrical & plumbing" },
  { id: "medical", label: "Medical & first aid" },
  { id: "safety", label: "Safety & emergency" },
  { id: "money", label: "Money & shopping" },

  { id: "camping", label: "Camping & outdoors" },
  { id: "fishing", label: "Fishing & sea" },
  { id: "farm", label: "Farm & countryside" },
  { id: "travel", label: "Travel & luggage" },
  { id: "cars", label: "Cars & bikes" },
  { id: "weather", label: "Weather instruments" },

  { id: "arts", label: "Arts & crafts", note: "Sewing and knitting too" },
  { id: "music", label: "Music instruments" },
  { id: "sports", label: "Sports gear" },
  { id: "toys", label: "Toys & games" },
  { id: "board-games", label: "Board games & puzzles" },
  { id: "party", label: "Party & celebration" },
  { id: "photography", label: "Photography & film" },
  { id: "bar", label: "Bar & coffee" },

  { id: "science", label: "Science lab" },
  { id: "tech", label: "Tech & gadgets" },
  { id: "space", label: "Space & astronomy" },

  { id: "vintage", label: "Vintage & retro" },
  { id: "military", label: "Military & historical" },
  { id: "religious", label: "Religious & festive" },
  { id: "asian", label: "Asian household" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const THEMES: { id: string; label: string; icon: string; values: CategoryId[] }[] = [
  { id: "home", label: "Home", icon: "🏠", values: ["kitchen", "bathroom", "home", "cleaning", "baby", "pets", "gardening", "clothing"] },
  { id: "work", label: "Work & School", icon: "✏️", values: ["school", "tools", "building", "electrical", "medical", "safety", "money"] },
  { id: "outdoors", label: "Outdoors & Travel", icon: "🧭", values: ["camping", "fishing", "farm", "travel", "cars", "weather"] },
  { id: "hobbies", label: "Hobbies & Fun", icon: "🎨", values: ["arts", "music", "sports", "toys", "board-games", "party", "photography", "bar"] },
  { id: "science", label: "Science & Tech", icon: "🔬", values: ["science", "tech", "space"] },
  { id: "culture", label: "Culture & History", icon: "🏛️", values: ["vintage", "military", "religious", "asian"] },
];

export const categoryLabel = (id: string | undefined) => CATEGORIES.find((c) => c.id === id)?.label ?? "Object";
