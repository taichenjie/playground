"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { GameHeader } from "@/components/games/game-header";
import { GUESS_SLUGS, SETUPS } from "../setups";
import { ROOM, parseCode, roomHref } from "./logic";
import { RoomGame } from "./room-game";

/** A room's page when the link carries its code, otherwise the join form. */
export function RoomEntry() {
  const code = parseCode(useSearchParams().get("code") ?? "");
  return code ? <RoomGame key={code} code={code} /> : <JoinRoom />;
}

/** "Play with friends": type a room's code to join, or pick a section to host. */
function JoinRoom() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const code = parseCode(value);
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-6 pb-10 sm:px-6">
      <GameHeader title="Play with friends" backHref="/guess" backLabel="Guess" />
      <form
        className="brut flex flex-col gap-4 rounded-[28px] bg-faces p-6 sm:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          if (code) router.push(roomHref(code));
        }}
      >
        <h2 className="wide text-3xl font-black uppercase">Join a room</h2>
        <p className="max-w-xl text-sm font-medium">
          Up to {ROOM.maxPlayers} players, each on their own phone. Everyone sees the same photo at the same moment, and the first correct answer gets the point.
        </p>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase())}
          maxLength={8}
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Room code"
          aria-label="Room code"
          className="brut w-full max-w-[14rem] rounded-2xl bg-paper px-4 py-3 font-display text-3xl tracking-[0.2em] outline-none focus:bg-white"
        />
        <button type="submit" disabled={!code} className="brut press w-fit rounded-full bg-pop px-8 py-3 text-lg font-extrabold text-paper disabled:opacity-50">
          Join →
        </button>
      </form>
      <section className="brut rounded-[28px] bg-paper p-6 sm:p-8">
        <h2 className="wide text-2xl font-black uppercase">Host a room</h2>
        <p className="mt-2 max-w-xl text-sm font-medium">Pick a section, set any filters under Free play, then tap Play with friends.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          {GUESS_SLUGS.map((slug) => (
            <Link key={slug} href={`/guess/${slug}`} className={`brut-sm press rounded-full px-5 py-2 font-extrabold ${SETUPS[slug].bg}`}>
              {SETUPS[slug].name}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
