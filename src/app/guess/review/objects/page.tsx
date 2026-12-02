import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ObjectReview } from "@/features/object/components/object-review";

export const metadata: Metadata = {
  title: "Review object photos",
  robots: { index: false },
};

/** Development-only page for checking Guess the Object's photos. */
export default function ObjectReviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <ObjectReview />;
}
