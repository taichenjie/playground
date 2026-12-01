import type { Metadata } from "next";
import { SectionLanding } from "@/components/layout/section-landing";
import { getSection } from "@/features/sections";

const section = getSection("guess");

export const metadata: Metadata = {
  title: section.name,
  description: section.description,
};

/** The Guess hub: every Guess section, live ones first. */
export default function GuessPage() {
  return <SectionLanding section={section} />;
}
