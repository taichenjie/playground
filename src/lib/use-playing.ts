"use client";

import { useEffect } from "react";

/**
 * While a round is on screen, the phone tab bar steps aside so the picture
 * and the keyboard get the room (see `body[data-playing]` in globals.css).
 */
export function usePlaying(on: boolean) {
  useEffect(() => {
    if (!on) return;
    document.body.dataset.playing = "";
    return () => {
      delete document.body.dataset.playing;
    };
  }, [on]);
}
