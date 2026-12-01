import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FaceReview } from "@/features/whos-that/components/face-review";

export const metadata: Metadata = {
  title: "Review photos",
  robots: { index: false },
};

/** Development-only page for reviewing photos that failed the automatic checks or were reported. */
export default function ReviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <FaceReview />;
}
