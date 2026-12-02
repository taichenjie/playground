"use client";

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
