import { formatHbar, toBigInt } from "@rell/core";

const GROUPING = new Intl.NumberFormat("en-US", { useGrouping: true, maximumFractionDigits: 0 });

export type Rounding = "round" | "floor";

/**
 * Formats an integer base-unit string by its decimals at two decimal places (owner decision, 2c).
 * `floor` is for minimums, so a shown "at least" is never above the real one. Tokens without
 * decimals stay whole.
 */
export function formatUnits(value: string, decimals: number, rounding: Rounding = "round"): string {
  const raw = toBigInt(value, "amount");
  const negative = raw < 0n;
  const abs = negative ? -raw : raw;
  const sign = negative ? "-" : "";
  if (decimals === 0) return `${sign}${GROUPING.format(abs)}`;
  const scale = 10n ** BigInt(decimals);
  const cents = decimals >= 2 ? scale / 100n : 1n;
  const hundredths = decimals >= 2 ? (rounding === "round" ? (abs + cents / 2n) / cents : abs / cents) : abs * 10n ** BigInt(2 - decimals);
  const whole = hundredths / 100n;
  const fraction = (hundredths % 100n).toString().padStart(2, "0");
  return `${sign}${GROUPING.format(whole)}.${fraction}`;
}

/** Estimates: rounded to 0.01 HBAR. */
export function hbarAbout(tinybar: string): string {
  return formatUnits(tinybar, 8, "round");
}

/** Minimums: truncated to 0.01 HBAR. */
export function hbarFloor(tinybar: string): string {
  return formatUnits(tinybar, 8, "floor");
}

/** Converts a decimal HBAR string as the server prints it ("76,295.95038291") to tinybar, or null. */
export function hbarDisplayToTinybar(text: string): string | null {
  const value = text.replaceAll(",", "");
  const match = /^(-?)(\d+)(?:\.(\d{1,8}))?$/.exec(value);
  if (match === null) return null;
  const [, sign = "", whole = "0", fraction = ""] = match;
  return `${sign}${(BigInt(whole) * 100_000_000n + BigInt(fraction.padEnd(8, "0"))).toString()}`;
}

/** Every significant decimal, for minimums and charged fees that must match the record. */
export function hbarExact(tinybar: string): string {
  return formatHbar(toBigInt(tinybar, "tinybar"), "exact");
}

export function sumBaseUnits(values: readonly string[]): string {
  return values.reduce((total, value) => total + BigInt(value), 0n).toString();
}

export function subtractBaseUnits(a: string, b: string): string {
  return (BigInt(a) - BigInt(b)).toString();
}

const TIME_UTC = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

const DATE_UTC = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatTimeUtc(iso: string): string {
  return `${TIME_UTC.format(new Date(iso))} UTC`;
}

export function formatDateTimeUtc(iso: string): string {
  const date = new Date(iso);
  return `${DATE_UTC.format(date)}, ${TIME_UTC.format(date)} UTC`;
}

export function formatDateUtc(iso: string): string {
  return DATE_UTC.format(new Date(iso));
}

const HBAR_INPUT = /^\d{1,12}(\.\d{1,8})?$/;
const PERCENT_INPUT = /^\d{1,2}(\.\d{1,2})?$/;

/** Parses an HBAR amount typed by the owner into tinybar, or null when it isn't a plain number. */
export function parseHbarInput(text: string): string | null {
  const value = text.trim().replaceAll(",", "");
  if (!HBAR_INPUT.test(value)) return null;
  const [whole = "0", fraction = ""] = value.split(".");
  return (BigInt(whole) * 100_000_000n + BigInt(fraction.padEnd(8, "0"))).toString();
}

/** Parses a percentage like "1.5" into basis points, or null. */
export function parsePercentInput(text: string): number | null {
  const value = text.trim();
  if (!PERCENT_INPUT.test(value)) return null;
  const [whole = "0", fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function bpsToPercentText(bps: number): string {
  const whole = Math.trunc(bps / 100);
  const fraction = String(bps % 100).padStart(2, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

export function tinybarToHbarInput(tinybar: string): string {
  const value = BigInt(tinybar);
  const fraction = (value % 100_000_000n).toString().padStart(8, "0").replace(/0+$/, "");
  return fraction ? `${value / 100_000_000n}.${fraction}` : (value / 100_000_000n).toString();
}
