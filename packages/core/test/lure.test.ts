import { describe, expect, it } from "vitest";
import { detectLure, LURE_WORDS } from "../src/lure.ts";

describe("detectLure (T-SEC-1)", () => {
  const refused = [
    { name: "Hederɑ Rewɑrd", symbol: "HRW", memo: "Clɑim incentive rewɑrds 100,000ℏ ɑt hxxps://hederɑnet᎐ɑpp" },
    { name: "Test Rewɑrd", symbol: "TRW", memo: "Clɑim at https://example.invalid (Rell test token)" },
    { name: "Free Voucher", symbol: "FV", memo: "" },
    { name: "Airdrop", symbol: "AD", memo: "Airdrop at our site" },
    { name: "Gift", symbol: "G", memo: "visit hedera-gift[.]com" },
    { name: "Gift", symbol: "G", memo: "go to www.gift.io" },
    { name: "WhiteIist spot", symbol: "WL", memo: "" },
    { name: "C L A I M", symbol: "CLAIM", memo: "" },
    { name: "cl\u200Bairn now", symbol: "X", memo: "" },
  ];

  it.each(refused)("refuses $name / $memo", (sample) => {
    expect(detectLure({ ...sample, reviewed: false })).not.toBeNull();
  });

  it("refuses the measured lure even if it were marked reviewed, through the lookalike rule", () => {
    const reason = detectLure({
      name: "Hederɑ Rewɑrd",
      symbol: "HRW",
      memo: "Clɑim incentive rewɑrds 100,000ℏ ɑt hxxps://hederɑnet᎐ɑpp",
      reviewed: true,
    });
    expect(reason).toEqual({ rule: "mixed_script", field: "memo", scripts: ["Ethiopic", "Latin"] });
  });

  it("explains the first rule hit without echoing token text", () => {
    expect(detectLure({ name: "Test Rewɑrd", symbol: "TRW", memo: "", reviewed: false })).toEqual({
      rule: "word",
      field: "name",
      word: "reward",
    });
    expect(detectLure({ name: "ok", symbol: "OK", memo: "https://example.invalid", reviewed: false })).toEqual({
      rule: "url",
      field: "memo",
    });
  });

  it.each([
    { name: "SaucerSwap", symbol: "SAUCE", memo: "" },
    { name: "USD Coin", symbol: "USDC", memo: "" },
    { name: "HBARX", symbol: "HBARX", memo: "" },
  ])("passes reviewed token $symbol", (sample) => {
    expect(detectLure({ ...sample, reviewed: true })).toBeNull();
  });

  it("lets reviewed tokens use a lure word but not a link or mixed scripts", () => {
    expect(detectLure({ name: "Reward Points", symbol: "RWD", memo: "", reviewed: true })).toBeNull();
    expect(detectLure({ name: "Reward Points", symbol: "RWD", memo: "", reviewed: false })?.rule).toBe("word");
    expect(detectLure({ name: "Points", symbol: "P", memo: "see points.app", reviewed: true })?.rule).toBe("url");
    expect(detectLure({ name: "Sаuce", symbol: "S", memo: "", reviewed: true })?.rule).toBe("mixed_script");
  });

  it("does not mistake decimals for domains", () => {
    expect(detectLure({ name: "Fee Token", symbol: "FEE", memo: "Costs 0.01 HBAR, v1.0", reviewed: false })).toBeNull();
  });

  it("covers every listed word", () => {
    for (const word of LURE_WORDS) {
      expect(detectLure({ name: `x ${word.toUpperCase()} y`, symbol: "X", memo: "", reviewed: false })).toEqual({
        rule: "word",
        field: "name",
        word,
      });
    }
  });
});
