/*
 * Automatic photo checks, shared by every Guess section. Pure: the numbers
 * come from scripts/check-photos.ts, which measures each image.
 *
 * Whole-photo limits are loose on purpose: a portrait on a dark stage or a
 * landscape crop is still a good clue. They only catch photos that are
 * genuinely broken: tiny, blurred, black or blank. Judging the subject (is
 * the face clear, uncovered, alone, big enough in the square the game shows)
 * is the face check's job.
 *
 * Calibrated by eye in December 2026, not on the earlier bulk approvals:
 * every failing photo and 144 random passes of the 774 Who's That? photos
 * were looked at the way the game shows them. Failures were right in 31 of
 * 34 cases (a cap's shadow can read as covered eyes); about 2 in 144 passes
 * were poor clues. Known gap: mirrored or lightly tinted sunglasses measure
 * like bare eyes and pass.
 */

export type PhotoMetrics = {
  width: number;
  height: number;
  /** Average brightness, 0–255. */
  brightness: number;
  /** Spread of brightness: low means flat or washed out. */
  contrast: number;
  /** Variance of edges (Laplacian) at 384px wide: low means blurred. */
  sharpness: number;
  /** Face detection, for sections about people. Absent until a detector is installed. */
  face?: FaceMetrics;
};

export type FaceMetrics = {
  /** Faces found with reasonable confidence. */
  count: number;
  /** The main face's detection confidence, 0–1. Covered or turned faces score low. */
  score: number;
  /** The main face's share of the image area, 0–1. */
  area: number;
  /** The main face's height as a share of the square the game shows (tall photos cropped from the top). */
  size?: number;
  /** Whether the whole main face sits inside the square the game shows (not cut off or cropped away). */
  inFrame: boolean;
  /** Share of the eyes and mouth that look uncovered (not behind dark glasses, a mask or a hand), 0–1. */
  landmarks: number;
};

export type Rules = {
  minWidth: number;
  minHeight: number;
  minBrightness: number;
  maxBrightness: number;
  minContrast: number;
  minSharpness: number;
  /** Width over height: panoramas are scenery, not a clue. (Group shots are the face check's job.) */
  maxWide: number;
  face: null | { minScore: number; minSize: number; maxSize: number; maxFaces: number; minLandmarks: number };
};

export const PHOTO_RULES: Rules = {
  minWidth: 180,
  minHeight: 220,
  minBrightness: 15,
  maxBrightness: 240,
  minContrast: 20,
  minSharpness: 15,
  maxWide: 2.2,
  face: null,
};

export const PEOPLE_RULES: Rules = {
  ...PHOTO_RULES,
  /*
   * Calibrated by eye (Dec 2026) on every failing photo and 96 random passes,
   * not on the bulk approvals. Confidence: clear close-ups score as low as
   * 0.63, so 0.6. Size: action shots and stage shots with faces under a
   * quarter of the visible square made poor clues; upper-body shots start
   * around 0.26.
   */
  face: { minScore: 0.6, minSize: 0.25, maxSize: 3, maxFaces: 1, minLandmarks: 1 },
};

export type Verdict = { passed: boolean; failures: string[]; pending: string[] };

/** Checks one photo's measurements against the rules. Missing face data leaves the photo pending, not passed. */
export function checkPhoto(m: PhotoMetrics, rules: Rules): Verdict {
  const failures: string[] = [];
  const pending: string[] = [];
  if (m.width < rules.minWidth || m.height < rules.minHeight) failures.push(`too small (${m.width}×${m.height})`);
  if (m.width / m.height > rules.maxWide) failures.push("panorama: too wide to be a clue");
  if (m.brightness < rules.minBrightness) failures.push("too dark");
  if (m.brightness > rules.maxBrightness) failures.push("too bright");
  if (m.contrast < rules.minContrast) failures.push("washed out");
  if (m.sharpness < rules.minSharpness) failures.push("blurred");
  if (rules.face) {
    const f = m.face;
    if (!f) pending.push("face check not run");
    else {
      if (f.count === 0) failures.push("no face found");
      else {
        if (f.count > rules.face.maxFaces) failures.push(`${f.count} faces: the answer must be the only face`);
        if (f.score < rules.face.minScore) failures.push("face unclear or covered");
        if (f.landmarks < rules.face.minLandmarks) failures.push("part of the face covered");
        if (!f.inFrame) failures.push("face cut off at the edge");
        const size = f.size ?? Math.sqrt(f.area);
        if (size < rules.face.minSize) failures.push("face too small in the frame");
        if (size > rules.face.maxSize) failures.push("face cropped too tight");
      }
    }
  }
  return { passed: failures.length === 0 && pending.length === 0, failures, pending };
}
