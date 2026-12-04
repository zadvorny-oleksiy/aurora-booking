import { describe, expect, it } from "vitest";

import { isReservedAddress } from "@/lib/email-address";

describe("isReservedAddress", () => {
  it.each([
    "demo.customer1@example.com",
    "a@mail.example.org",
    "e2e-admin@aurora.test",
    "x@shop.example",
    "x@nowhere.invalid",
    "X@EXAMPLE.NET",
  ])("treats %s as undeliverable", (address) => {
    expect(isReservedAddress(address)).toBe(true);
  });

  it.each(["anna@gmail.com", "a@myexample.com", "a@example.com.ua", "a@test.com"])(
    "sends to %s",
    (address) => {
      expect(isReservedAddress(address)).toBe(false);
    },
  );
});
