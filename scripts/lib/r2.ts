/*
 * The Cloudflare R2 bucket the Guess photos are served from. Needs these in
 * .env.local (never commit them): R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,
 * R2_SECRET_ACCESS_KEY, R2_BUCKET.
 */

import { existsSync } from "node:fs";
import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

export const R2_NEEDS = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;

/** The bucket and a client for it, or the settings missing from .env.local. */
export function r2(): { client: S3Client; bucket: string } | { missing: string[] } {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const missing = R2_NEEDS.filter((k) => !process.env[k]);
  if (missing.length) return { missing };
  return {
    bucket: process.env.R2_BUCKET!,
    client: new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
    }),
  };
}

/** Every key in the bucket under a prefix ("foods/"). */
export async function existingKeys(client: S3Client, bucket: string, prefix = ""): Promise<Set<string>> {
  const keys = new Set<string>();
  let token: string | undefined;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }));
    for (const o of page.Contents ?? []) if (o.Key) keys.add(o.Key);
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return keys;
}
