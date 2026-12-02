"use client";

import { motion } from "motion/react";
import { TIERS, pointsFor, tierFor, type Answer, type Tier } from "@/lib/guess/scoring";

/** What an answer would score right now; it drops a tier as the clock runs (or, in a ladder, with each new photo). */
export function LiveTier({ tier, tiers = TIERS, hint }: { tier: Tier; tiers?: Tier[]; hint: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-[11px] font-bold">Worth now</span>
      <motion.span
        key={tier.id}
        initial={{ scale: 1.25, opacity: 0.4 }}
        animate={{ scale: 1, opacity: 1 }}
        className="rounded-full border-2 border-ink px-3 py-1 font-display text-sm"
        style={{ background: tier.color, color: tier.ink }}
      >
        {tier.icon} {tier.label} +{hint ? Math.round(tier.points / 2) : tier.points}
      </motion.span>
      <span className="flex gap-1" aria-hidden>
        {tiers.map((t) => (
          <span key={t.id} className="size-2.5 rounded-full border-2 border-ink" style={{ background: t.points <= tier.points ? t.color : "transparent" }} />
        ))}
      </span>
    </div>
  );
}

export function TierBadge({ answer, big = false }: { answer: Answer; big?: boolean }) {
  const t = tierFor(answer);
  if (big) {
    return (
      <motion.div
        initial={{ scale: 0.6, rotate: -6, opacity: 0 }}
        animate={{ scale: 1, rotate: -2, opacity: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 14 }}
        className="brut w-fit rounded-2xl px-5 py-3"
        style={{ background: t.color, color: t.ink, boxShadow: t.id === "lightning" ? "4px 4px 0 #141414, 0 0 32px #ffc53d" : undefined }}
      >
        <p className="wide text-3xl leading-none font-black uppercase sm:text-4xl">
          {t.icon} {t.label}
        </p>
        <p className="mt-1 font-display text-2xl">+{pointsFor(answer)}</p>
      </motion.div>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border-2 border-ink px-2 py-0.5 font-display text-[11px] whitespace-nowrap"
      style={{ background: t.color, color: t.ink }}
    >
      {t.icon} {t.label}
    </span>
  );
}
