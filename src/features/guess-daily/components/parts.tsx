"use client";

import { clueUrl } from "@/features/guess/media";
import type { DailyPicture, Feedback, Tile } from "../logic";

/** Letter blanks in the answer's shape, with letters found so far. */
export function Blanks({ shape, known, name }: { shape: string; known: Record<number, string>; name?: string | null }) {
  let k = 0;
  const letters = name ? [...name.normalize("NFKD").replace(/[̀-ͯ]/g, "")].filter((c) => /[\p{L}\p{N}]/u.test(c)) : null;
  const wordsOf = shape.split(" ").map((w) =>
    [...w].map((ch) => {
      if (ch !== "_") return { ch, slot: false };
      const i = k++;
      return { ch: letters?.[i] ?? known[i] ?? "", slot: true };
    }),
  );
  return (
    <div className="flex flex-wrap justify-center gap-x-2 gap-y-1" aria-label={`${k} letters`}>
      {wordsOf.map((w, wi) => (
        <span key={wi} className="inline-flex gap-[2px]">
          {w.map((c, ci) =>
            c.slot ? (
              <span
                key={ci}
                className={`flex h-4 w-[0.62rem] items-end justify-center border-b-2 font-mono text-[10px] leading-none font-black uppercase sm:h-5 sm:w-3 sm:text-xs ${
                  name ? "border-sports" : c.ch ? "border-sports text-ink" : "border-ink/60"
                }`}
              >
                {c.ch}
              </span>
            ) : (
              <span key={ci} className="flex h-4 items-end font-mono text-[10px] leading-none font-black sm:h-5 sm:text-xs">
                {c.ch}
              </span>
            ),
          )}
        </span>
      ))}
    </div>
  );
}

const TILE_BG: Record<Tile["state"], string> = { right: "bg-sports", close: "bg-daily", absent: "bg-miss text-paper" };

/** A wrong try's letters, coloured. */
export function TryTiles({ feedback }: { feedback: Feedback }) {
  return (
    <div className="flex flex-wrap justify-center gap-x-1.5 gap-y-1">
      {feedback.tiles.map((w, wi) => (
        <span key={wi} className="inline-flex gap-[2px]">
          {w.map((t, ti) => (
            <span key={ti} className={`flex size-4 items-center justify-center rounded-[3px] border border-ink font-mono text-[9px] font-black uppercase sm:size-5 sm:text-[11px] ${TILE_BG[t.state]}`}>
              {t.ch}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

/** The frame a picture sits in: its photo and its topic label. */
export function PictureFrame({ picture, className = "", style }: { picture: DailyPicture; className?: string; style?: React.CSSProperties }) {
  return (
    <div className="relative aspect-square overflow-hidden rounded-[18px] border-2 border-ink bg-ink">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={clueUrl(picture.image)}
        alt={`Mystery ${picture.label.toLowerCase()}`}
        draggable={false}
        className={`size-full select-none ${picture.logo ? "bg-white object-contain p-[12%]" : picture.topic === "face" ? "object-cover object-top" : "object-cover"} ${className}`}
        style={style}
      />
      <span className="absolute top-2 left-2 rounded-full border-2 border-ink bg-paper px-2 py-0.5 font-mono text-[10px] font-black tracking-wide uppercase">{picture.label}</span>
    </div>
  );
}
