export const TINYBAR_PER_HBAR = 100_000_000n;
export const BPS_DENOMINATOR = 10_000n;

const INTEGER = /^-?\d+$/;
const CENT_TINYBAR = TINYBAR_PER_HBAR / 100n;

export function hbar(whole: bigint): bigint {
  return whole * TINYBAR_PER_HBAR;
}

/** Parses an integer string from a boundary. Throws on anything that is not a plain integer. */
export function toBigInt(value: string | bigint, label: string): bigint {
  if (typeof value === "bigint") return value;
  if (!INTEGER.test(value)) throw new TypeError(`${label} must be an integer string, got ${JSON.stringify(value)}`);
  return BigInt(value);
}

export function maxOf(first: bigint, ...rest: bigint[]): bigint {
  return rest.reduce((max, value) => (value > max ? value : max), first);
}

export function minOf(first: bigint, ...rest: bigint[]): bigint {
  return rest.reduce((min, value) => (value < min ? value : min), first);
}

export function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new RangeError("ceilDiv needs a positive denominator");
  return numerator >= 0n ? (numerator + denominator - 1n) / denominator : numerator / denominator;
}

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function render(tinybar: bigint): string {
  const sign = tinybar < 0n ? "-" : "";
  const abs = tinybar < 0n ? -tinybar : tinybar;
  const whole = groupThousands((abs / TINYBAR_PER_HBAR).toString());
  const fraction = (abs % TINYBAR_PER_HBAR).toString().padStart(8, "0").replace(/0+$/, "");
  return `${sign}${whole}${fraction ? `.${fraction}` : ""}`;
}

/**
 * HBAR text for refusal parameters, never for fee tables.
 * - `exact`: every significant decimal, for limits and minimums that must match what is signed.
 * - `about`: rounded half up to 0.01 HBAR, falling back to full precision below 0.01.
 * - `floor`: truncated to 0.01 HBAR, for amounts compared against a threshold they fell short of.
 */
export function formatHbar(tinybar: bigint, mode: "exact" | "about" | "floor"): string {
  if (mode === "exact") return render(tinybar);
  const abs = tinybar < 0n ? -tinybar : tinybar;
  if (abs < CENT_TINYBAR) return render(tinybar);
  const sign = tinybar < 0n ? -1n : 1n;
  const cents = mode === "about" ? (abs + CENT_TINYBAR / 2n) / CENT_TINYBAR : abs / CENT_TINYBAR;
  return render(sign * cents * CENT_TINYBAR);
}

/** Basis points as a percentage string: 79 becomes "0.79", 150 becomes "1.5". */
export function formatBps(bps: bigint | number): string {
  const value = BigInt(bps);
  const sign = value < 0n ? "-" : "";
  const abs = value < 0n ? -value : value;
  const fraction = (abs % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  return `${sign}${abs / 100n}${fraction ? `.${fraction}` : ""}`;
}
