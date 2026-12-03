import type { Metadata } from "next";
import { DailyGame } from "@/features/guess-daily/components/daily-game";

export const metadata: Metadata = {
  title: "Pixiq Daily",
  description: "Six pictures, two minutes: a face, a place, a dish, an animal, a thing and a brand. The same six for everyone, new every day.",
};

/** The Pixiq Daily of 6: one Daily across every Guess topic. */
export default function DailyPage() {
  return <DailyGame />;
}
