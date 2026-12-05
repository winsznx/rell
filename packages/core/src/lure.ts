import { collapseWhitespace, fold, mixedScriptWords, skeleton, skeletonVariants, stripMarks } from "./fold.ts";

export const LURE_WORDS = ["claim", "reward", "voucher", "airdrop at", "visit", "whitelist", "incentive"] as const;

export type LureWord = (typeof LURE_WORDS)[number];
export type LureField = "name" | "symbol" | "memo";

/** Why text was judged a lure. Carries no token text, so it is safe to show and to log. */
export type LureReason =
  | { rule: "mixed_script"; field: LureField; scripts: string[] }
  | { rule: "url"; field: LureField }
  | { rule: "word"; field: LureField; word: LureWord };

export interface LureInput {
  name: string;
  symbol: string;
  memo: string;
  /** In SaucerSwap's reviewed list. Skips the word rule only. */
  reviewed: boolean;
}

const FIELDS: readonly LureField[] = ["name", "symbol", "memo"];

const URL_SHAPE =
  /:\/\/|\bhxxps?\b|\bwww\.|\b[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.|\[\.\]|\(\.\))[a-z]{2,63}\b/u;

const WORD_KEYS: readonly (readonly [LureWord, string])[] = LURE_WORDS.map((word) => [word, skeleton(word)] as const);

function hasUrlShape(text: string): boolean {
  return URL_SHAPE.test(collapseWhitespace(stripMarks(fold(text))));
}

function lureWordIn(text: string): LureWord | null {
  const variants = skeletonVariants(text).flatMap((variant) => {
    const collapsed = collapseWhitespace(variant);
    const unmarked = collapseWhitespace(stripMarks(variant));
    return collapsed === unmarked ? [collapsed] : [collapsed, unmarked];
  });
  for (const [word, key] of WORD_KEYS) {
    if (variants.some((variant) => variant.includes(key))) return word;
  }
  return null;
}

/** Section 13.2. Returns the first rule that fires, checking name, symbol, then memo. */
export function detectLure(input: LureInput): LureReason | null {
  for (const field of FIELDS) {
    const text = input[field];
    const mixed = mixedScriptWords(text)[0];
    if (mixed) return { rule: "mixed_script", field, scripts: mixed.scripts };
    if (hasUrlShape(text)) return { rule: "url", field };
    if (!input.reviewed) {
      const word = lureWordIn(text);
      if (word) return { rule: "word", field, word };
    }
  }
  return null;
}
