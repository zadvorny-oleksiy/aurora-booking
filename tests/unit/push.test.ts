import { describe, expect, it } from "vitest";

import { deadTokens, pushMessage } from "@/lib/push";
import { registerPushTokenSchema } from "@/lib/validation/push";

const booking = {
  id: "11111111-1111-4111-8111-111111111111",
  serviceName: "Women's haircut",
  staffName: "Olivia Hart",
  startsAt: "2030-01-07T07:00:00.000Z",
  timeZone: "Europe/Kyiv",
};
const TOKEN = "ExponentPushToken[abcdefghijklmnop]";

describe("pushMessage", () => {
  it("writes the reminder in salon time and links to the booking", () => {
    expect(pushMessage("reminder", booking, "en", TOKEN)).toEqual({
      to: TOKEN,
      title: "See you tomorrow",
      body: "Women's haircut with Olivia Hart at 09:00.",
      sound: "default",
      data: { bookingId: booking.id, url: `/bookings/${booking.id}` },
    });
  });

  it("speaks the device's language", () => {
    const message = pushMessage("cancelled_by_salon", booking, "uk", TOKEN);
    expect(message.title).toBe("Салон скасував запис");
    expect(message.body).toContain("7 січня о 09:00");
  });
});

describe("deadTokens", () => {
  it("finds tokens of uninstalled apps, in the order they were sent", () => {
    const messages = [{ to: "a" }, { to: "b" }, { to: "c" }];
    const response = {
      data: [
        { status: "ok" },
        { status: "error", details: { error: "DeviceNotRegistered" } },
        { status: "error", details: { error: "MessageRateExceeded" } },
      ],
    };
    expect(deadTokens(messages, response)).toEqual(["b"]);
  });

  it("ignores answers it does not understand", () => {
    expect(deadTokens([{ to: "a" }], null)).toEqual([]);
    expect(deadTokens([{ to: "a" }], { errors: [{ code: "PUSH_TOO_MANY" }] })).toEqual([]);
  });
});

describe("registerPushTokenSchema", () => {
  it("accepts Expo tokens only", () => {
    expect(registerPushTokenSchema.safeParse({ token: TOKEN, platform: "ios" }).success).toBe(true);
    expect(
      registerPushTokenSchema.safeParse({ token: "fcm-raw-token", platform: "android" }).success,
    ).toBe(false);
  });
});
