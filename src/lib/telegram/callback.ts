import { z } from "zod";

/**
 * Inline-keyboard button payloads ("callback data"). Telegram allows at most 64 bytes, so each is a
 * one-letter kind plus a value. Everything that comes back from Telegram is parsed and validated
 * here before the bot acts on it — it is user input like any other.
 */
export type Callback =
  | { kind: "service"; serviceId: string }
  | { kind: "staff"; staffId: string | "any" }
  | { kind: "week"; offset: number }
  | { kind: "date"; date: string }
  | { kind: "time"; startsAt: string }
  | { kind: "back"; to: "service" | "staff" | "date" }
  | { kind: "confirm" }
  | { kind: "restart" }
  | { kind: "manage"; bookingId: string };

const uuid = z.uuid();
const date = z.iso.date();

export function encodeCallback(c: Callback): string {
  switch (c.kind) {
    case "service":
      return `s:${c.serviceId}`;
    case "staff":
      return `p:${c.staffId}`;
    case "week":
      return `w:${c.offset}`;
    case "date":
      return `d:${c.date}`;
    case "time":
      // Minutes since 1970 in base 36: 6 characters instead of a 24-character ISO string.
      return `t:${(Date.parse(c.startsAt) / 60_000).toString(36)}`;
    case "back":
      return `b:${c.to}`;
    case "confirm":
      return "ok";
    case "restart":
      return "x";
    case "manage":
      return `m:${c.bookingId}`;
  }
}

export function decodeCallback(data: string | undefined): Callback | null {
  if (!data || data.length > 64) return null;
  if (data === "ok") return { kind: "confirm" };
  if (data === "x") return { kind: "restart" };
  const [prefix, value = ""] = [data.slice(0, 1), data.slice(2)];
  if (data[1] !== ":") return null;

  switch (prefix) {
    case "s":
      return uuid.safeParse(value).success ? { kind: "service", serviceId: value } : null;
    case "p":
      return value === "any" || uuid.safeParse(value).success
        ? { kind: "staff", staffId: value }
        : null;
    case "w": {
      const offset = Number(value);
      return Number.isInteger(offset) && offset >= 0 && offset <= 8
        ? { kind: "week", offset }
        : null;
    }
    case "d":
      return date.safeParse(value).success ? { kind: "date", date: value } : null;
    case "t": {
      if (!/^[0-9a-z]{1,8}$/.test(value)) return null;
      const ms = parseInt(value, 36) * 60_000;
      return Number.isSafeInteger(ms)
        ? { kind: "time", startsAt: new Date(ms).toISOString() }
        : null;
    }
    case "b":
      return value === "service" || value === "staff" || value === "date"
        ? { kind: "back", to: value }
        : null;
    case "m":
      return uuid.safeParse(value).success ? { kind: "manage", bookingId: value } : null;
    default:
      return null;
  }
}
