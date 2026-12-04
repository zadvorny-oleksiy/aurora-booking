import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { uk } from "@/i18n/uk";
import { paymentLabel, paymentState } from "@/lib/payment-state";

describe("paymentState", () => {
  it("means 'pay at the salon' when no online payment was started", () => {
    expect(paymentState([])).toBeNull();
    expect(paymentLabel(null, false, en.payment)).toBe("pay at the salon");
  });

  it("lets a successful attempt win over abandoned ones", () => {
    expect(paymentState([{ status: "failed" }, { status: "paid" }, { status: "pending" }])).toBe(
      "paid",
    );
  });

  it("falls back to paying at the salon when the checkout was not completed", () => {
    expect(paymentState([{ status: "failed" }])).toBe("failed");
    expect(paymentLabel("pending", false, en.payment)).toBe(
      "online payment not completed, pay at the salon",
    );
  });

  it("flags a refund for a cancelled paid booking", () => {
    expect(paymentLabel("paid", true, en.payment)).toBe("paid online, the salon will refund it");
    expect(paymentLabel("paid", true, uk.payment)).toBe("оплачено онлайн, салон поверне кошти");
  });
});
