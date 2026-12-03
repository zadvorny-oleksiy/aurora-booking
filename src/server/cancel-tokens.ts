import "server-only";

import { createHash, randomBytes } from "node:crypto";

/**
 * One-time cancellation tokens.
 * - 32 random bytes (256 bits) from the OS's secure generator: impossible to guess.
 * - Only the SHA-256 hash is stored, so a database leak does not reveal working links.
 *   (A fast hash is fine here: unlike passwords, the token is long and random.)
 * - Single use and expiry are enforced by the UPDATE that uses the token (see bookings.ts).
 */
export function createCancelToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashCancelToken(token) };
}

export function hashCancelToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
