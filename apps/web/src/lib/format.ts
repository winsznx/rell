import { formatHbar, toBigInt } from "@rell/core";

const GROUPING = new Intl.NumberFormat("en-US", { useGrouping: true, maximumFractionDigits: 0 });

/**
 * Formats an integer base-unit string by its decimals, truncating rather than
 * rounding so a shown minimum is never above the real one.
 */
export function formatUnits(value: string, decimals: number): string {
  const negative = value.startsWith("-");
  const digits = (negative ? value.slice(1) : value).replace(/^0+(?=\d)/, "");
  const padded = digits.padStart(decimals + 1, "0");
  const whole = padded.slice(0, padded.length - decimals);
  const fraction = decimals > 0 ? padded.slice(padded.length - decimals) : "";
  const maxFraction = whole === "0" ? 4 : 2;
  const shownFraction = fraction.slice(0, maxFraction).replace(/0+$/, "");
  const wholeText = GROUPING.format(BigInt(whole));
  const sign = negative ? "-" : "";
  return shownFraction.length > 0 ? `${sign}${wholeText}.${shownFraction}` : `${sign}${wholeText}`;
}

/** Rounded to 0.01 HBAR, the same rounding refusal text uses. */
export function hbarAbout(tinybar: string): string {
  return formatHbar(toBigInt(tinybar, "tinybar"), "about");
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
