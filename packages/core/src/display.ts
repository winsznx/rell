import { fold } from "./fold.ts";
import type { TokenFacts } from "./types.ts";

/** Controls, bidi overrides and zero-width characters: anything that can hide or reorder text on screen. */
const HIDDEN = /[\p{Cc}\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/gu;

export const MODEL_TEXT_MAX = 32;

/** Section 13.5: plain text that cannot become a link. `://` is shown as `[:]//`. */
export function defang(text: string): string {
  return text.replace(HIDDEN, "").replaceAll("://", "[:]//");
}

/** Sections 12.2 and 13.5: folded, defanged, single-line, at most 32 characters. */
export function modelSafeText(text: string): string {
  const folded = fold(text).replace(/\p{Cc}/gu, " ").replace(/\s+/gu, " ").trim();
  return Array.from(defang(folded)).slice(0, MODEL_TEXT_MAX).join("");
}

export type ModelTokenText =
  | { tokenId: string }
  | { tokenId: string; name: string; symbol: string; memo: string };

/** Token text as it may enter a model prompt. Refused tokens contribute their ID only (12.2). */
export function tokenTextForModel(
  token: Pick<TokenFacts, "tokenId" | "name" | "symbol" | "memo">,
  refused: boolean,
): ModelTokenText {
  if (refused) return { tokenId: token.tokenId };
  return {
    tokenId: token.tokenId,
    name: modelSafeText(token.name),
    symbol: modelSafeText(token.symbol),
    memo: modelSafeText(token.memo),
  };
}
