import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LevelCheck } from "@/features/guess/components/level-check";

export const metadata: Metadata = {
  title: "Check levels",
  robots: { index: false },
};

/** Development-only page for hand-checking the level and region tag of the best-known Faces, a small batch at a time. */
export default function LevelCheckPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <LevelCheck />;
}
