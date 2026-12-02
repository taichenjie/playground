/*
 * Where Guess photos are kept: straight in the Cloudflare R2 bucket when its
 * keys are in .env.local, otherwise in public/ (served by the dev server).
 * Keys look like "faces/abc-1234.webp" or "countries/3f9a0c1b2d.webp" and are
 * the same in both places, so the site only needs NEXT_PUBLIC_FACES_BASE_URL.
 *
 * Set PHOTOS_LOCAL=1 to keep new photos in public/ even when R2 keys exist.
 */

import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const R2_KEYS = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;

/** "r2" when new photos go to the bucket, "local" when they go to public/. */
export const photoTarget: "r2" | "local" = !process.env.PHOTOS_LOCAL && R2_KEYS.every((k) => process.env[k]) ? "r2" : "local";

let client: S3Client | undefined;
const r2 = () =>
  (client ??= new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  }));
const bucket = () => process.env.R2_BUCKET!;

const clean = (key: string) => key.replace(/^\/+/, "");
/** Where a photo key lives on disk. */
export const localPath = (key: string) => join("public", clean(key));

/** Stores a WebP photo under its key. */
export async function putPhoto(key: string, data: Buffer): Promise<void> {
  if (photoTarget === "local") {
    mkdirSync(dirname(localPath(key)), { recursive: true });
    writeFileSync(localPath(key), data);
    return;
  }
  await r2().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: clean(key),
      Body: data,
      ContentType: "image/webp",
      // Keys include a content hash, so a photo at a given key never changes.
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

/** A photo's bytes: from public/ if it's there, otherwise from R2. */
export async function getPhoto(key: string): Promise<Buffer> {
  if (existsSync(localPath(key))) return readFileSync(localPath(key));
  if (!R2_KEYS.every((k) => process.env[k])) throw new Error(`${key} isn't in public/ and there are no R2 keys`);
  const res = await r2().send(new GetObjectCommand({ Bucket: bucket(), Key: clean(key) }));
  return Buffer.from(await res.Body!.transformToByteArray());
}

/** Whether a photo exists in public/ or (when there are keys) in R2. */
export async function hasPhoto(key: string): Promise<boolean> {
  if (existsSync(localPath(key))) return true;
  if (!R2_KEYS.every((k) => process.env[k])) return false;
  try {
    await r2().send(new HeadObjectCommand({ Bucket: bucket(), Key: clean(key) }));
    return true;
  } catch (e) {
    if ((e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404) return false;
    throw e;
  }
}

/** Removes a photo from wherever it is. */
export async function removePhoto(key: string): Promise<void> {
  if (existsSync(localPath(key))) unlinkSync(localPath(key));
  if (photoTarget === "r2") await r2().send(new DeleteObjectCommand({ Bucket: bucket(), Key: clean(key) }));
}
