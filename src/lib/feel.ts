/*
 * Small sounds and a phone buzz for right and wrong answers, with a mute
 * switch kept in the browser. Tones are made on the fly (no sound files).
 */

import { readJSON, writeJSON } from "./storage";

const KEY = "pixiq:sound:v1";
export const soundOn = () => readJSON<boolean>(KEY) ?? true;
export const setSoundOn = (on: boolean) => writeJSON(KEY, on);

let ctx: AudioContext | null = null;

function tone(freq: number, at: number, length: number, type: OscillatorType = "triangle") {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = ctx.currentTime + at;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

/** A rising chirp (bigger with a bonus) for right, a low thud for wrong. */
export function feel(kind: "right" | "wrong", bonus = 1) {
  if (!soundOn()) return;
  try {
    ctx ??= new AudioContext();
    if (kind === "right") {
      const notes = bonus > 1 ? [660, 880, 1175] : [660, 990];
      notes.forEach((f, i) => tone(f, i * 0.07, 0.16));
      navigator.vibrate?.(30);
    } else {
      tone(180, 0, 0.22, "sine");
      navigator.vibrate?.([40, 40, 40]);
    }
  } catch {
    // No audio here: play on silently.
  }
}
