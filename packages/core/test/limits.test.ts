import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkLimits, DAY_MS, remainingToday, spendOf, spentInWindow, type SpendEntry } from "../src/limits.ts";
import { renderRefusal } from "../src/refusals.ts";
import { DEFAULT_LIMITS, type OwnerLimits } from "../src/types.ts";
import { HBAR, NOW } from "./fixtures.ts";

describe("spend accounting (AC11.1)", () => {
  it("counts HBAR out and the HBAR value of tokens sold, never fees or no-outflow steps", () => {
    expect(
      spendOf([{ kind: "none" }, { kind: "token_sale", hbarValueTinybar: 400n * HBAR }, { kind: "hbar_out", tinybar: 50n * HBAR }]),
    ).toBe(450n * HBAR);
    expect(() => spendOf([{ kind: "hbar_out", tinybar: -1n }])).toThrow(RangeError);
  });

  it("uses a rolling 24 hour window", () => {
    const ledger: SpendEntry[] = [
      { at: NOW - DAY_MS, tinybar: 100n },
      { at: NOW - DAY_MS + 1, tinybar: 10n },
      { at: NOW, tinybar: 1n },
      { at: NOW + 1, tinybar: 1000n },
    ];
    expect(spentInWindow(ledger, NOW)).toBe(11n);
  });
});

describe("checkLimits", () => {
  it("refuses over the per-action limit with the 9.6 text", () => {
    const refusal = checkLimits({ amountTinybar: 1_500n * HBAR, ledger: [], now: NOW, limits: DEFAULT_LIMITS });
    expect(refusal).toEqual({ code: "over_limit", params: { amount: "1,500", limitName: "per-action", limit: "1,000" } });
    expect(renderRefusal(refusal!)).toBe("1,500 HBAR is over your per-action limit of 1,000.");
  });

  it("refuses over the daily limit showing what the day would total", () => {
    const ledger = [{ at: NOW - 3_600_000, tinybar: 1_500n * HBAR }];
    const refusal = checkLimits({ amountTinybar: 600n * HBAR, ledger, now: NOW, limits: DEFAULT_LIMITS });
    expect(refusal?.params).toEqual({ amount: "2,100", limitName: "daily", limit: "2,000" });
    expect(remainingToday(ledger, NOW, DEFAULT_LIMITS)).toBe(500n * HBAR);
  });

  it("allows exactly the limit", () => {
    expect(checkLimits({ amountTinybar: 1_000n * HBAR, ledger: [], now: NOW, limits: DEFAULT_LIMITS })).toBeNull();
  });

  it("T-F11-1: no sequence of approved actions exceeds the per-action or rolling daily limit", () => {
    const limitsArb = fc
      .record({ perAction: fc.bigInt({ min: 1n, max: 10_000n * HBAR }), perDay: fc.bigInt({ min: 1n, max: 20_000n * HBAR }) })
      .map(
        ({ perAction, perDay }): OwnerLimits => ({
          ...DEFAULT_LIMITS,
          perActionTinybar: perAction.toString(),
          perDayTinybar: perDay.toString(),
        }),
      );
    const actionsArb = fc.array(
      fc.record({ gapMs: fc.integer({ min: 0, max: 2 * DAY_MS }), amount: fc.bigInt({ min: 0n, max: 15_000n * HBAR }) }),
      { maxLength: 60 },
    );

    fc.assert(
      fc.property(limitsArb, actionsArb, (limits, actions) => {
        const approved: SpendEntry[] = [];
        let now = NOW;
        for (const { gapMs, amount } of actions) {
          now += gapMs;
          if (checkLimits({ amountTinybar: amount, ledger: approved, now, limits }) === null) {
            approved.push({ at: now, tinybar: amount });
          }
        }
        const perAction = BigInt(limits.perActionTinybar);
        const perDay = BigInt(limits.perDayTinybar);
        for (const entry of approved) {
          expect(entry.tinybar).toBeLessThanOrEqual(perAction);
          expect(spentInWindow(approved, entry.at)).toBeLessThanOrEqual(perDay);
        }
      }),
    );
  });
});
