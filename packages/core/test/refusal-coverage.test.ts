import { describe, expect, it } from "vitest";
import { evaluateAirdrop } from "../src/airdrop.ts";
import { chooseRoute } from "../src/idle.ts";
import { checkLimits } from "../src/limits.ts";
import { checkerVetoRefusal, checkKeyType, checkSlippage, checkStale, checkTxMatch } from "../src/policy.ts";
import { placeholdersOf, REFUSAL_FOOTER, REFUSAL_TEXT, renderRefusal } from "../src/refusals.ts";
import { DEFAULT_FEES } from "../src/fees.ts";
import { DEFAULT_LIMITS, type Refusal, type RefusalCode } from "../src/types.ts";
import { exampleA, HBAR, NOW, token } from "./fixtures.ts";

const thin = { poolId: "0.0.8", reserveHbarTinybar: (25n * HBAR).toString(), reserveToken: "100000000000" };
const shallow = { poolId: "0.0.8", reserveHbarTinybar: (60_000n * HBAR).toString(), reserveToken: "1000000000000" };

const PRODUCERS: Record<RefusalCode, () => Refusal | null> = {
  lure: () => evaluateAirdrop(exampleA({ token: token({ name: "Test Rewɑrd", memo: "Clɑim at https://example.invalid (Rell test token)" }) })).refusal,
  impersonation: () => evaluateAirdrop(exampleA({ token: token({ symbol: "USDC" }) })).refusal,
  unknown_token: () => evaluateAirdrop(exampleA({ pool: null })).refusal,
  thin_pool: () => evaluateAirdrop(exampleA({ pool: thin })).refusal,
  price_impact: () => evaluateAirdrop(exampleA({ pool: shallow })).refusal,
  slippage: () => checkSlippage(371n * HBAR, 39_609_000_000n),
  price_disagreement: () => evaluateAirdrop(exampleA({ secondPriceDiffBps: 900 })).refusal,
  fees_exceed_value: () => evaluateAirdrop(exampleA({ quoteTinybar: "1000000" })).refusal,
  over_limit: () => checkLimits({ amountTinybar: 1_001n * HBAR, ledger: [], now: NOW, limits: DEFAULT_LIMITS }),
  custom_fee_token: () => evaluateAirdrop(exampleA({ token: token({ hasCustomFees: true }) })).refusal,
  paused: () =>
    chooseRoute({
      amountTinybar: 1_000n * HBAR,
      rate: 144_890_000n,
      fees: DEFAULT_FEES,
      marketQuoteHbarx: null,
      poolHbarTinybar: null,
      mintPaused: true,
      mintSimulationOk: true,
    }).refusal,
  sender_gone: () => evaluateAirdrop(exampleA({ senders: [{ accountId: "0.0.7", amount: "1", senderHolds: false }] })).refusal,
  checker_veto: () => checkerVetoRefusal("Second price is missing."),
  tx_mismatch: () => checkTxMatch({ minOut: "39609000000" }, { minOut: "1" }),
  stale: () => checkStale(0, 10 * 60_000, 5),
  key_type: () => checkKeyType("THRESHOLD"),
};

describe("T-F11-3: every refusal code is reachable with its placeholders filled", () => {
  it.each(Object.keys(REFUSAL_TEXT) as RefusalCode[])("%s", (code) => {
    const refusal = PRODUCERS[code]();
    expect(refusal?.code).toBe(code);
    for (const key of placeholdersOf(code)) expect(refusal?.params[key]).toMatch(/\S/);
    const text = renderRefusal(refusal!);
    expect(text).not.toMatch(/[{}]/);
    expect(text).not.toContain("\u2014");
  });

  it("has no text with an em dash", () => {
    for (const text of [...Object.values(REFUSAL_TEXT), REFUSAL_FOOTER]) expect(text).not.toContain("\u2014");
  });
});
