"use client";

import { useState } from "react";

/* Filter rows and chips, shared by the menu and the themed picker. */

export function FilterRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <p className="font-display text-sm">
        {label}
        {hint && <span className="ml-2 font-mono text-[10px] font-bold text-ink-soft">{hint}</span>}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Chip({ on, n, title, onClick, children }: { on: boolean; n?: number; title?: string; onClick: () => void; children: React.ReactNode }) {
  const empty = n === 0 && !on;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={empty}
      aria-pressed={on}
      title={empty ? "None with your other filters" : title}
      className={`brut-sm press rounded-full px-3.5 py-1.5 text-sm font-extrabold disabled:cursor-not-allowed disabled:opacity-40 ${on ? "bg-ink text-paper" : "bg-paper"}`}
    >
      {children}
      {n !== undefined && <span className="ml-1.5 font-mono text-[10px] opacity-70">{n}</span>}
    </button>
  );
}

/**
 * "Make it yours": everything past the big Play button, folded away so a
 * topic page never overwhelms. The summary says what's set while it's shut.
 */
export function Fold({ label, summary, children }: { label: string; summary?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-5 rounded-2xl border-2 border-ink bg-paper">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left"
      >
        <span className="font-extrabold">{label}</span>
        {summary && <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-bold text-ink-soft">{summary}</span>}
        <span aria-hidden className="ml-auto font-display text-lg">
          {open ? "−" : "+"}
        </span>
      </button>
      {open && <div className="border-t-2 border-ink px-4 pb-4">{children}</div>}
    </div>
  );
}
