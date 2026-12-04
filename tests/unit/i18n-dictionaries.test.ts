import { describe, expect, it } from "vitest";
import { z } from "zod";

import { en } from "@/i18n/en";
import { translateFieldErrors, validationMessage } from "@/i18n/dictionaries";
import { uk } from "@/i18n/uk";
import { signUpSchema } from "@/lib/validation/auth";
import { createBookingSchema } from "@/lib/validation/booking";

/** Every text path in a dictionary, e.g. "book.title" (functions count as texts). */
function paths(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    paths(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("dictionaries", () => {
  it("have the same texts in English and Ukrainian", () => {
    expect(paths(uk)).toEqual(paths(en));
  });

  it("have no empty texts", () => {
    const empty = (dict: object) =>
      paths(dict).filter((path) => {
        const value = path.split(".").reduce<unknown>((o, k) => (o as never)[k], dict);
        return typeof value === "string" && value.trim() === "";
      });
    expect(empty(en)).toEqual([]);
    expect(empty(uk)).toEqual([]);
  });

  it("use Ukrainian plural forms", () => {
    expect(uk.admin.analytics.bookingsCount(1)).toBe("1 запис");
    expect(uk.admin.analytics.bookingsCount(3)).toBe("3 записи");
    expect(uk.admin.analytics.bookingsCount(5)).toBe("5 записів");
    expect(uk.admin.analytics.bookingsCount(21)).toBe("21 запис");
    expect(uk.admin.analytics.lastDays(7)).toBe("Останні 7 днів");
    expect(en.admin.analytics.bookingsCount(1)).toBe("1 booking");
  });
});

describe("validation messages", () => {
  it("are keys that both languages translate", () => {
    const booking = createBookingSchema.safeParse({
      serviceId: "x",
      staffId: "x",
      startsAt: "x",
      customerName: "",
      customerEmail: "not-an-email",
      customerPhone: "abc",
    });
    const signUp = signUpSchema.safeParse({ fullName: "", email: "x", password: "short" });
    const messages = [...booking.error!.issues, ...signUp.error!.issues]
      .filter((issue) => !["serviceId", "staffId"].includes(String(issue.path[0])))
      .map((issue) => issue.message);
    expect(messages.length).toBeGreaterThan(4);
    for (const key of messages) {
      expect(Object.keys(en.v)).toContain(key);
    }
  });

  it("are translated into the visitor's language", () => {
    const parsed = signUpSchema.safeParse({ fullName: "", email: "a@b.co", password: "short" });
    const errors = translateFieldErrors(uk, z.flattenError(parsed.error!).fieldErrors);
    expect(errors.fullName).toEqual(["Введіть ім'я."]);
    expect(errors.password).toEqual(["Щонайменше 8 символів."]);
    expect(validationMessage(en, "unknown key")).toBe("unknown key");
  });
});
