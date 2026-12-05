import { describe, expect, it } from "vitest";
import { detectImpersonation, impersonationRefusal } from "../src/impersonation.ts";
import { renderRefusal } from "../src/refusals.ts";
import { REVIEWED_MAINNET } from "./fixtures.ts";

describe("detectImpersonation (13.3)", () => {
  it("flags a lookalike USDC with a different ID and names the real one", () => {
    const found = detectImpersonation({ tokenId: "0.0.666", name: "USD Coin", symbol: "UЅDC" }, REVIEWED_MAINNET, "mainnet");
    expect(found).toMatchObject({ symbol: "USDC", id: "0.0.666", realId: "0.0.456858" });
    expect(renderRefusal(impersonationRefusal(found!, "mainnet"))).toBe("Fake USDC. This is token 0.0.666. The real one is 0.0.456858.");
  });

  it("passes the real token", () => {
    expect(detectImpersonation({ tokenId: "0.0.456858", name: "USD Coin", symbol: "USDC" }, REVIEWED_MAINNET, "mainnet")).toBeNull();
    expect(detectImpersonation({ tokenId: "0.0.1183558", name: "SAUCE", symbol: "SAUCE" }, [], "testnet")).toBeNull();
  });

  it("flags HBAR and the Planck sign, which have no token ID", () => {
    const hbar = detectImpersonation({ tokenId: "0.0.5", name: "Hedera", symbol: "ＨBAR" }, [], "mainnet");
    expect(hbar).toMatchObject({ symbol: "HBAR", realId: null, native: true });
    expect(renderRefusal(impersonationRefusal(hbar!, "mainnet"))).toBe(
      "Fake HBAR. This is token 0.0.5. The real one is native HBAR, which is not a token.",
    );
    expect(detectImpersonation({ tokenId: "0.0.5", name: "x", symbol: "ħ" }, [], "mainnet")?.symbol).toBe("ℏ");
  });

  it("matches names against reviewed names too", () => {
    expect(detectImpersonation({ tokenId: "0.0.7", name: "SaucerSwap", symbol: "SSW" }, REVIEWED_MAINNET, "mainnet")?.realId).toBe(
      "0.0.731861",
    );
  });

  it("points to the mainnet ID when the testnet ID is unknown", () => {
    const found = detectImpersonation({ tokenId: "0.0.8", name: "x", symbol: "HBARX" }, [], "testnet");
    expect(impersonationRefusal(found!, "testnet").params.realId).toBe("0.0.834116 on mainnet");
  });

  it("trusts the reviewed list where no ID is known for this network", () => {
    const reviewed = [{ tokenId: "0.0.4242", symbol: "USDC", name: "USD Coin" }];
    expect(detectImpersonation({ tokenId: "0.0.4242", name: "USD Coin", symbol: "USDC" }, reviewed, "testnet")).toBeNull();
    expect(detectImpersonation({ tokenId: "0.0.4243", name: "USD Coin", symbol: "USDC" }, reviewed, "testnet")?.realId).toBe("0.0.456858");
  });

  it("ignores unrelated tokens", () => {
    expect(detectImpersonation({ tokenId: "0.0.9", name: "Plain Token", symbol: "PLN" }, REVIEWED_MAINNET, "mainnet")).toBeNull();
    expect(detectImpersonation({ tokenId: "0.0.9", name: "", symbol: "" }, REVIEWED_MAINNET, "mainnet")).toBeNull();
  });
});
