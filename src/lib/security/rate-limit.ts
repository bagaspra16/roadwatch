import { hashFingerprint } from "./tokens";

interface BucketEntry {
  timestamps: number[];
}

const rateBuckets = new Map<string, BucketEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Sliding-window in-memory rate limiter for anonymous write/verification endpoints.
 * Prevents spam, brute-force token guessing, and ID enumeration bursts.
 */
export function checkRateLimit(
  action: string,
  identifier: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const key = `${action}:${hashFingerprint(identifier)}`;
  const now = Date.now();
  const cutoff = now - windowMs;

  const entry = rateBuckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  entry.timestamps.push(now);
  rateBuckets.set(key, entry);

  // Prune stale keys periodically
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.timestamps.every((ts) => ts <= cutoff)) {
        rateBuckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

export function getClientIdentifier(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for");
  const realIp = headers.get("x-real-ip");
  const ip = forwardedFor?.split(",")[0]?.trim() || realIp?.trim() || "unknown-ip";
  const ua = headers.get("user-agent")?.slice(0, 80) || "unknown-ua";
  return `${ip}|${ua}`;
}
