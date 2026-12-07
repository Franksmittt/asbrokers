import "server-only";

import { createHash } from "crypto";
import { cookies } from "next/headers";

const COOKIE = "asb_enq_rl";
const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_PER_WINDOW = 3;

type RateBucket = { count: number; resetAt: number };

function hashIp(ip: string | null): string {
  return createHash("sha256")
    .update(ip ?? "unknown")
    .digest("hex")
    .slice(0, 24);
}

function parseBucket(raw: string | undefined): RateBucket | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as RateBucket;
    if (
      typeof parsed.count !== "number" ||
      typeof parsed.resetAt !== "number" ||
      !Number.isFinite(parsed.count) ||
      !Number.isFinite(parsed.resetAt)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Soft cookie rate limit for contact enquiries (per browser + IP hash).
 * Not a hard security boundary on multi-instance serverless, but stops casual floods.
 */
export async function consumeEnquiryRateLimit(ip: string | null): Promise<{
  allowed: boolean;
  remaining: number;
}> {
  try {
    const store = await cookies();
    const keyHint = hashIp(ip);
    const existing = parseBucket(store.get(COOKIE)?.value);
    const now = Date.now();

    let bucket: RateBucket;
    if (!existing || existing.resetAt <= now) {
      bucket = { count: 1, resetAt: now + WINDOW_MS };
    } else if (existing.count >= MAX_PER_WINDOW) {
      return { allowed: false, remaining: 0 };
    } else {
      bucket = { count: existing.count + 1, resetAt: existing.resetAt };
    }

    store.set(COOKIE, JSON.stringify({ ...bucket, k: keyHint }), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: new Date(bucket.resetAt),
    });

    return { allowed: true, remaining: Math.max(0, MAX_PER_WINDOW - bucket.count) };
  } catch {
    // cookies() unavailable outside a request — allow through.
    return { allowed: true, remaining: MAX_PER_WINDOW };
  }
}
