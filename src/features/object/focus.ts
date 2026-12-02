/*
 * Where a Guess the Object zoom starts: the most detailed patch of the
 * photo, leaning towards the middle (where the object usually is). Pure:
 * the photo builder measures the detail, this picks the spot.
 */

/**
 * Picks the focus point from a grid of detail values (row by row, `w` × `h`,
 * higher = more edges). The window the player first sees is 1/zoom of the
 * photo each way; the best window is the one with the most detail, weighted
 * towards the centre. Returns the transform origin [x, y] (0..1) that puts
 * that window on screen at `zoom`: scaling around an origin keeps the view
 * inside the photo, so no clamping is needed beyond 0..1.
 */
export function pickFocus(detail: ArrayLike<number>, w: number, h: number, zoom: number): [number, number] {
  const s = Math.max(1.01, zoom);
  const ww = Math.max(1, Math.round(w / s));
  const wh = Math.max(1, Math.round(h / s));
  // Summed-area table for fast window sums.
  const sat = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += Number(detail[y * w + x]) || 0;
      sat[(y + 1) * (w + 1) + x + 1] = sat[y * (w + 1) + x + 1] + row;
    }
  }
  const sum = (x0: number, y0: number) =>
    sat[(y0 + wh) * (w + 1) + x0 + ww] - sat[y0 * (w + 1) + x0 + ww] - sat[(y0 + wh) * (w + 1) + x0] + sat[y0 * (w + 1) + x0];
  let best = -1;
  let cx = 0.5;
  let cy = 0.5;
  for (let y0 = 0; y0 + wh <= h; y0++) {
    for (let x0 = 0; x0 + ww <= w; x0++) {
      const mx = (x0 + ww / 2) / w;
      const my = (y0 + wh / 2) / h;
      const centre = Math.exp(-((mx - 0.5) ** 2 + (my - 0.5) ** 2) / (2 * 0.22 ** 2));
      const score = sum(x0, y0) * (0.35 + centre);
      if (score > best) {
        best = score;
        cx = mx;
        cy = my;
      }
    }
  }
  // The origin f whose scaled view is centred on c: f - f/s + 1/(2s) = c.
  const origin = (c: number) => Math.min(1, Math.max(0, (c - 1 / (2 * s)) / (1 - 1 / s)));
  return [Number(origin(cx).toFixed(3)), Number(origin(cy).toFixed(3))];
}
