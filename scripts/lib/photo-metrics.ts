/*
 * Size, exposure and sharpness of one image, for the automatic photo checks
 * (src/lib/guess/quality.ts). Used by scripts/check-photos.ts and
 * scripts/build-countries.ts.
 */

import sharp from "sharp";
import type { PhotoMetrics } from "../../src/lib/guess/quality.ts";

export async function measure(file: string | Buffer): Promise<PhotoMetrics> {
  const meta = await sharp(file).metadata();
  const grey = sharp(file).greyscale().resize({ width: 384 });
  const stats = await grey.clone().stats();
  // Edge strength: variance of the Laplacian. Blurred photos have weak, even edges.
  const edges = await grey.clone().convolve({ width: 3, height: 3, kernel: [0, 1, 0, 1, -4, 1, 0, 1, 0], offset: 128 }).raw().toBuffer();
  let mean = 0;
  for (const v of edges) mean += v;
  mean /= edges.length;
  let variance = 0;
  for (const v of edges) variance += (v - mean) ** 2;
  return {
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    brightness: stats.channels[0].mean,
    contrast: stats.channels[0].stdev,
    sharpness: variance / edges.length,
  };
}
