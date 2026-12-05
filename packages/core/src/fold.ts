import { CONFUSABLES } from "./data/confusables.ts";
import { SCRIPT_NAMES } from "./data/scripts.ts";

const IGNORABLE = /\p{Default_Ignorable_Code_Point}/gu;
const MARKS = /\p{M}/gu;
const WHITESPACE_RUN = /\s+/gu;
const COMMON_OR_INHERITED = /[\p{Script=Common}\p{Script=Inherited}]/u;
const PUNCTUATION_OR_SYMBOL = /[\p{P}\p{S}\p{Z}]/u;
const COMMON = /\p{Script=Common}/u;

const SCRIPT_TESTS: readonly (readonly [string, RegExp])[] = SCRIPT_NAMES.map(
  (name) => [name, new RegExp(`^\\p{Script=${name}}$`, "u")] as const,
);

/** UTS #39 augmented script sets, so Japanese and Korean words that legitimately mix Han are one script. */
const AUGMENTED: Readonly<Record<string, readonly string[]>> = {
  Han: ["Han", "Han+Bopomofo", "Japanese", "Korean"],
  Hiragana: ["Japanese"],
  Katakana: ["Japanese"],
  Hangul: ["Korean"],
  Bopomofo: ["Han+Bopomofo"],
};

type MapScope = "all" | "non_ascii";

function mapConfusables(text: string, scope: MapScope): string {
  let out = "";
  for (const char of text) {
    const codePoint = char.codePointAt(0) ?? 0;
    out += scope === "non_ascii" && codePoint < 0x80 ? char : (CONFUSABLES.get(codePoint) ?? char);
  }
  return out;
}

function baseForm(text: string): string {
  return text.normalize("NFKD").replace(IGNORABLE, "");
}

/**
 * Readable lookalike folding for display and model input: NFKD, invisible characters removed,
 * non-ASCII confusables mapped to their prototype, lowercased. ASCII is left as typed so that
 * "community" does not become "cornrnunity".
 */
export function fold(text: string): string {
  return mapConfusables(baseForm(text).toLowerCase(), "non_ascii").normalize("NFD").toLowerCase();
}

/**
 * UTS #39 skeleton, lowercased, for comparing strings: two strings that look alike share a skeleton.
 * Lowercases before mapping so that case differences do not split skeletons.
 */
export function skeleton(text: string): string {
  return mapConfusables(baseForm(text).toLowerCase(), "all").normalize("NFD").toLowerCase();
}

/**
 * Both orders of case folding and confusable mapping. The table is case sensitive
 * (capital I maps to l, small i does not), so a lookalike can hide from one order but not both.
 */
export function skeletonVariants(text: string): readonly string[] {
  const caseFirst = skeleton(text);
  const mapFirst = mapConfusables(baseForm(text), "all").normalize("NFD").toLowerCase();
  return caseFirst === mapFirst ? [caseFirst] : [caseFirst, mapFirst];
}

export function stripMarks(text: string): string {
  return text.replace(MARKS, "");
}

export function collapseWhitespace(text: string): string {
  return text.replace(WHITESPACE_RUN, " ").trim();
}

export function scriptOf(char: string): string {
  if (COMMON_OR_INHERITED.test(char)) return "Common";
  for (const [name, test] of SCRIPT_TESTS) {
    if (test.test(char)) return name;
  }
  return "Unknown";
}

function splitWords(text: string): string[] {
  const words: string[] = [];
  let current = "";
  for (const char of text) {
    if (/\s/u.test(char) || (PUNCTUATION_OR_SYMBOL.test(char) && COMMON.test(char))) {
      if (current) words.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  if (current) words.push(current);
  return words;
}

/** Scripts found in each word that mixes scripts, using UTS #39 resolved script sets. */
export function mixedScriptWords(text: string): { scripts: string[] }[] {
  const mixed: { scripts: string[] }[] = [];
  for (const word of splitWords(text.replace(IGNORABLE, ""))) {
    const scripts = new Set<string>();
    for (const char of word) {
      const script = scriptOf(char);
      if (script !== "Common") scripts.add(script);
    }
    const [first, ...rest] = [...scripts].map((script) => AUGMENTED[script] ?? [script]);
    if (!first) continue;
    const resolved = first.filter((candidate) => rest.every((set) => set.includes(candidate)));
    if (resolved.length === 0) mixed.push({ scripts: [...scripts].sort() });
  }
  return mixed;
}

export function mixesScriptsInWord(text: string): boolean {
  return mixedScriptWords(text).length > 0;
}
