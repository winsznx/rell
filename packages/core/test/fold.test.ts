import { describe, expect, it } from "vitest";
import { CONFUSABLES } from "../src/data/confusables.ts";
import { SCRIPT_NAMES } from "../src/data/scripts.ts";
import { fold, mixedScriptWords, mixesScriptsInWord, scriptOf, skeleton, skeletonVariants } from "../src/fold.ts";

describe("confusables table", () => {
  it("is generated from UTS #39 data", () => {
    expect(CONFUSABLES.size).toBeGreaterThan(6000);
    expect(CONFUSABLES.get(0x0251)).toBe("a");
    expect(CONFUSABLES.get(0x0430)).toBe("a");
    expect(CONFUSABLES.get(0x0127)).toBe("h\u0335");
  });

  it("only names scripts the engine can compile", () => {
    for (const name of SCRIPT_NAMES) expect(() => new RegExp(`\\p{Script=${name}}`, "u")).not.toThrow();
  });
});

describe("fold", () => {
  it("maps lookalikes, strips invisibles and lowercases", () => {
    expect(fold("Hederɑ Rewɑrd")).toBe("hedera reward");
    expect(fold("Cl\u200Baim\uFE0F")).toBe("claim");
    expect(fold("ＣＬＡＩＭ")).toBe("claim");
    expect(fold("САUСЕ")).toBe("cauce");
  });

  it("leaves ASCII readable", () => {
    expect(fold("Community")).toBe("community");
  });
});

describe("skeleton", () => {
  it("gives lookalikes the same skeleton", () => {
    expect(skeleton("claim")).toBe(skeleton("clairn"));
    expect(skeleton("USDC")).toBe(skeleton("ՍSDС"));
    expect(skeleton("HBAR")).toBe(skeleton("ＨＢＡＲ"));
  });

  it("is case insensitive in at least one variant", () => {
    const upper = skeletonVariants("cIaim");
    expect(upper).toContain(skeleton("claim"));
    expect(skeletonVariants("CLAIM")).toContain(skeleton("claim"));
  });

  it("keeps the Planck sign distinct from a plain h", () => {
    expect(skeleton("ℏ")).toBe(skeleton("ħ"));
    expect(skeleton("ℏ")).not.toBe(skeleton("h"));
  });
});

describe("mixesScriptsInWord", () => {
  it("flags Latin mixed with another script inside one word", () => {
    expect(mixesScriptsInWord("hxxps://hederɑnet᎐ɑpp")).toBe(true);
    expect(mixedScriptWords("Неdera")[0]?.scripts).toEqual(["Cyrillic", "Latin"]);
  });

  it("allows separate words in separate scripts and common symbols", () => {
    expect(mixesScriptsInWord("Hedera Хедера")).toBe(false);
    expect(mixesScriptsInWord("100,000ℏ rewards")).toBe(false);
    expect(mixesScriptsInWord("USDC/日本")).toBe(false);
  });

  it("treats Japanese and Korean Han mixes as one script", () => {
    expect(mixesScriptsInWord("東京タワー")).toBe(false);
    expect(mixesScriptsInWord("漢字한글")).toBe(false);
    expect(mixesScriptsInWord("ひらがなabc")).toBe(true);
  });

  it("names scripts", () => {
    expect(scriptOf("ɑ")).toBe("Latin");
    expect(scriptOf("᎐")).toBe("Ethiopic");
    expect(scriptOf("ℏ")).toBe("Common");
  });
});
