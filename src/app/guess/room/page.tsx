import type { Metadata } from "next";
import { Suspense } from "react";
import { RoomEntry } from "@/features/guess/room/join-room";

export const metadata: Metadata = {
  title: "Play with friends",
  description: "Live Guess rooms: race your friends on the same photos. Join with a 4-letter code, or host one from any Guess section.",
};

/** Live rooms: /guess/room to type a code, /guess/room?code=BCDF to be in that room. */
export default function RoomPage() {
  return (
    <Suspense fallback={<div className="mx-auto mt-6 h-[420px] w-full max-w-5xl animate-pulse rounded-[32px] bg-paper-deep" />}>
      <RoomEntry />
    </Suspense>
  );
}
