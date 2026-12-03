import "server-only";

import { randomBytes } from "node:crypto";

import { getSiteUrl } from "@/lib/env";

import type { PaymentProvider } from "./provider";

/** Checkout ids of the mock provider: "mock_" + 24 random bytes, base64url (32 characters). */
export const mockRefPattern = /^mock_[A-Za-z0-9_-]{32}$/;

/**
 * A stand-in for a real provider, so the full flow can be tried without money or a merchant
 * account. Its "hosted payment page" is /pay/mock/[ref] in this app. The ref is random and
 * unguessable, like a real checkout URL, so only the person who started the checkout can use it.
 */
export const mockProvider: PaymentProvider = {
  name: "mock",
  async createCheckout() {
    const providerRef = `mock_${randomBytes(24).toString("base64url")}`;
    return { providerRef, url: `${getSiteUrl()}/pay/mock/${providerRef}` };
  },
};
