"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ROUND_CHOICES } from "@/lib/guess/scoring";
import { describe, levelsFor, optionsFor, parseChoice, quickPicksFor, searchOptions, themeChips, type Choice } from "../logic";
import { plural, type GuessSetup } from "../setups";
import { Chip, FilterRow, Fold } from "./chips";

type Counts = { pool: number; facets: Record<string, Record<string, number>> };

/**
 * Free play for sections with themes: the picker that never overwhelms. One
 * big Play button (a random mix, or your mix once you've picked), a few
 * rotating quick picks, icon themes that open to their categories, and a
 * search over every filter. Difficulty and round length stay one tap away.
 */
export function ThemedPicker({
  setup,
  day,
  choice,
  counts,
  fresh,
  loading,
  locked = false,
  set,
  play,
  extra,
  summary,
}: {
  setup: GuessSetup;
  /** Today's puzzle number: the quick picks rotate with it. */
  day: number;
  choice: Choice;
  counts: Counts | undefined;
  /** The counts belong to the current choice. */
  fresh: boolean;
  loading: boolean;
  /** No free rounds left today: the play buttons are off. */
  locked?: boolean;
  set: (next: Choice) => void;
  /** Starts a round; with a choice, that one (a quick pick) instead of the current. */
  play: (next?: Choice) => void;
  /** Shown first inside "Make it yours" (the Typed / Pick from 4 switch). */
  extra?: React.ReactNode;
  /** What "Make it yours" says while folded. */
  summary?: string;
}) {
  const themes = setup.themes ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [shift, setShift] = useState(0);
  const picks = quickPicksFor(setup, day, 4, shift);
  const found = searchOptions(setup, search, counts?.facets);
  const themed = new Set(themes.flatMap((t) => themeChips(t).map((c) => c.facet)));
  const loose = setup.facets.filter((f) => !themed.has(f.id) && !f.searchOnly);
  const picked = setup.facets.flatMap((f) => (choice.facets[f.id] ?? []).map((v) => ({ facet: f.id, value: v })));
  const labelOf = (facet: string, value: string) => optionsFor(setup, facet, counts?.facets[facet]).find((o) => o.id === value)?.label ?? value;
  const n = (facet: string, value: string) => counts?.facets[facet]?.[value];
  const toggle = (facet: string, value: string) => {
    const now = choice.facets[facet] ?? [];
    set({ ...choice, facets: { ...choice.facets, [facet]: now.includes(value) ? now.filter((v) => v !== value) : [...now, value] } });
  };
  const pool = counts?.pool ?? 0;
  const short = fresh && pool < choice.count;
  const theme = themes.find((t) => t.id === open);

  return (
    <div className="mt-4">
      {/* The big button */}
      <button
        type="button"
        data-burst
        disabled={loading || locked || !fresh || short}
        onClick={() => play()}
        className="brut press flex w-full flex-col items-center rounded-[24px] bg-pop px-6 py-5 text-paper disabled:opacity-60"
      >
        <span className="wide text-3xl font-black uppercase sm:text-4xl">▶ Play {choice.count}</span>
        <span className="mt-1 font-mono text-xs font-bold">
          {picked.length ? describe(setup, choice) : "A random mix of everything"}
          {fresh && !short && ` · ${pool} ${plural(setup)}`}
          {short && ` · not enough ${plural(setup)} in this mix yet`}
        </span>
      </button>

      {picked.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="font-display text-sm">Your mix</span>
          {picked.map((p) => (
            <button
              key={`${p.facet}:${p.value}`}
              type="button"
              onClick={() => toggle(p.facet, p.value)}
              aria-label={`Remove ${labelOf(p.facet, p.value)}`}
              className="brut-sm press rounded-full bg-ink px-3 py-1 text-sm font-extrabold text-paper"
            >
              {labelOf(p.facet, p.value)} ✕
            </button>
          ))}
          <button type="button" onClick={() => set({ ...choice, facets: {} })} className="font-mono text-xs font-bold underline">
            Back to random
          </button>
        </div>
      )}

      {/* Quick picks */}
      {picks.length > 0 && (
        <div className="mt-5">
          <div className="flex items-baseline gap-3">
            <p className="font-display text-sm">Quick picks</p>
            {(setup.quickPicks?.length ?? 0) > picks.length && (
              <button type="button" onClick={() => setShift((s) => s + picks.length)} className="font-mono text-[10px] font-bold text-ink-soft underline">
                more ideas ↻
              </button>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {picks.map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={loading || locked}
                onClick={() => play({ ...parseChoice(setup, new URLSearchParams(p.query)), level: choice.level, count: choice.count })}
                className="brut-sm press rounded-full bg-daily px-4 py-2 text-sm font-extrabold disabled:opacity-60"
              >
                {p.label} →
              </button>
            ))}
          </div>
        </div>
      )}

      <Fold label="Make it yours" summary={summary}>
      {extra}
      {/* Themes */}
      <p className="mt-5 font-display text-sm">
        Or build your own <span className="ml-2 font-mono text-[10px] font-bold text-ink-soft">pick a theme, then categories</span>
      </p>
      <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {themes.map((t) => {
          const chips = themeChips(t);
          const inIt = chips.filter((c) => (choice.facets[c.facet] ?? []).includes(c.value)).length;
          // A theme with one value is a switch: it picks that value instead of opening.
          const only = chips.length === 1 ? chips[0] : null;
          const dark = only ? inIt > 0 : open === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => (only ? toggle(only.facet, only.value) : setOpen(open === t.id ? null : t.id))}
              {...(only ? { "aria-pressed": inIt > 0 } : { "aria-expanded": open === t.id })}
              className={`brut-sm press relative flex flex-col items-center gap-1 rounded-2xl px-2 py-3 ${dark ? "bg-ink text-paper" : "bg-paper"}`}
            >
              <span className="text-2xl" aria-hidden>
                {t.icon}
              </span>
              <span className="text-center text-xs leading-tight font-extrabold">{t.label}</span>
              {inIt > 0 && !only && (
                <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border-2 border-ink bg-pop font-mono text-[10px] font-bold text-paper">
                  {inIt}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <AnimatePresence initial={false}>
        {theme && (
          <motion.div
            key={theme.id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-2 flex flex-wrap gap-2 rounded-2xl bg-paper-deep p-3">
              {themeChips(theme).map((c) => (
                <Chip key={`${c.facet}:${c.value}`} on={(choice.facets[c.facet] ?? []).includes(c.value)} n={n(c.facet, c.value)} onClick={() => toggle(c.facet, c.value)}>
                  {labelOf(c.facet, c.value)}
                </Chip>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search */}
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search categories…"
        aria-label="Search categories"
        className="brut-sm mt-4 w-full rounded-full bg-paper px-4 py-2 text-sm font-bold outline-none focus:ring-4 focus:ring-pop"
      />
      {search.trim() && (
        <div className="mt-2 flex flex-wrap gap-2">
          {found.length ? (
            found.map((o) => (
              <Chip
                key={`${o.facet}:${o.id}`}
                on={(choice.facets[o.facet] ?? []).includes(o.id)}
                n={n(o.facet, o.id)}
                title={o.note}
                onClick={() => toggle(o.facet, o.id)}
              >
                {o.label}
              </Chip>
            ))
          ) : (
            <span className="font-mono text-xs font-bold text-ink-soft">Nothing matches “{search.trim()}”</span>
          )}
        </div>
      )}

      {/* Other filters, difficulty, length */}
      {loose.map((f) => {
        const on = choice.facets[f.id] ?? [];
        return (
          <FilterRow key={f.id} label={f.label}>
            <Chip on={!on.length} onClick={() => set({ ...choice, facets: { ...choice.facets, [f.id]: [] } })}>
              {f.anyLabel}
            </Chip>
            {optionsFor(setup, f.id, counts?.facets[f.id]).map((o) => (
              <Chip key={o.id} on={on.includes(o.id)} n={n(f.id, o.id)} title={o.note} onClick={() => toggle(f.id, o.id)}>
                {o.label}
              </Chip>
            ))}
          </FilterRow>
        );
      })}
      <div className="flex flex-wrap gap-x-8">
        <FilterRow label="Difficulty">
          {levelsFor(setup).map((l) => (
            <Chip key={l.id} on={choice.level === l.id} title={l.note} onClick={() => set({ ...choice, level: l.id })}>
              {l.label}
            </Chip>
          ))}
        </FilterRow>
        <FilterRow label="Round">
          {ROUND_CHOICES.map((k) => (
            <Chip key={k} on={choice.count === k} onClick={() => set({ ...choice, count: k })}>
              {k}
            </Chip>
          ))}
        </FilterRow>
      </div>
      </Fold>
    </div>
  );
}
