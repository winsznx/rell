import { defang, renderRefusal, REFUSAL_FOOTER } from "@rell/core";
import type {
  AirdropData,
  AllowanceData,
  Candidate,
  CandidateCode,
  Finding,
  IdleHbarData,
  SourceName,
  Verdict,
} from "@rell/core";
import { formatTimeUtc, formatUnits, hbarAbout, subtractBaseUnits } from "./format";

export type MotifState = "open" | "closed" | "working" | "left";

export interface NumberRow {
  label: string;
  value: string;
  source: string;
  readAt: string;
  mainnetReading: boolean;
}

export interface RouteOption {
  label: string;
  fee: string | null;
  steps: string[];
}

export interface TokenText {
  name: string;
  symbol: string;
  tokenId: string;
  memo: string;
}

export interface FindingView {
  id: string;
  title: string;
  line: string;
  note: string | null;
  value: string | null;
  verdict: Verdict;
  motif: MotifState;
  reason: string;
  numbers: NumberRow[];
  rateLine: string | null;
  risk: string[];
  route: RouteOption[];
  routeEmpty: string;
  refusalText: string | null;
  token: TokenText | null;
}

const SOURCE_LABEL: Record<SourceName, string> = {
  mirror_node: "Hedera mirror node",
  saucerswap_api: "SaucerSwap API",
  saucerswap_router: "SaucerSwap router",
  stader_contract: "Stader contract",
  geckoterminal: "GeckoTerminal",
  fee_table: "Fee table",
  owner_limits: "Your limits",
  x402_price: "Paid price feed",
};

const PLAN_STEPS: Partial<Record<CandidateCode, string[]>> = {
  claim_swap: ["Claim", "Approve exact amount to router", "Swap"],
  claim_keep: ["Claim"],
  revoke: ["Revoke"],
  native_stake: ["Set staking node"],
};

export function hbarText(tinybar: string): string {
  return `${hbarAbout(tinybar)} HBAR`;
}

export function spenderName(spender: AllowanceData["spender"]): string {
  switch (spender.name) {
    case "saucerswap_router":
      return "SaucerSwap router";
    case "stader":
      return "Stader";
    case "unknown":
      return `Unknown contract ${spender.accountId}`;
    default:
      return defang(spender.label);
  }
}

function candidateOf(finding: Finding, code: CandidateCode): Candidate | undefined {
  return finding.candidates.find((candidate) => candidate.code === code);
}

export function candidateLabel(finding: Finding, candidate: Candidate): string {
  switch (candidate.code) {
    case "claim_swap":
      return "Claim and swap";
    case "claim_keep":
      return "Claim";
    case "leave":
      return "Leave it";
    case "revoke":
      return "Revoke";
    case "keep":
      return "Keep";
    case "native_stake": {
      const node = candidate.params["nodeId"] ?? stakeNodeOf(finding);
      return node === null ? "Stake" : `Stake to node ${node}`;
    }
    case "no_change":
    case "no_deposit":
      return "Not now";
    case "deposit":
      return "Deposit";
  }
}

function stakeNodeOf(finding: Finding): number | null {
  if (finding.data.kind === "native_stake") return finding.data.proposedNodeId;
  if (finding.data.kind === "idle_hbar") return finding.data.proposedNodeId;
  return null;
}

function refusalLine(finding: Finding): string | null {
  return finding.refusal === null ? null : renderRefusal(finding.refusal);
}

function airdropRow(finding: Finding, data: AirdropData): Pick<FindingView, "title" | "line" | "note" | "value" | "motif"> {
  const symbol = defang(data.token.symbol);
  const title = `${symbol} airdrop`;
  const amount = formatUnits(data.amount, data.token.decimals);
  const swap = candidateOf(finding, "claim_swap");
  const keep = candidateOf(finding, "claim_keep");
  const quote = data.quoteTinybar;

  if (finding.verdict === "do" && swap !== undefined && quote !== null) {
    return {
      title,
      line: `Sells for about ${hbarAbout(quote)} HBAR. Fees about ${hbarAbout(swap.feeTinybar)}.`,
      note: data.token.reviewed ? null : "Not reviewed by SaucerSwap",
      value: `+${hbarAbout(subtractBaseUnits(quote, swap.feeTinybar))} HBAR`,
      motif: "open",
    };
  }
  if (finding.verdict === "do" && keep !== undefined) {
    return {
      title,
      line: `Reviewed token. Claiming costs about ${hbarAbout(keep.feeTinybar)} HBAR.`,
      note: null,
      value: amount,
      motif: "open",
    };
  }
  if (finding.verdict === "do") {
    return {
      title,
      line: finding.codeReason,
      note: data.token.reviewed ? null : "Not reviewed by SaucerSwap",
      value: quote === null ? null : hbarText(quote),
      motif: "open",
    };
  }
  if (finding.refusal?.code === "fees_exceed_value") {
    return { title, line: "Fees would eat it.", note: null, value: quote === null ? null : hbarText(quote), motif: "left" };
  }
  return {
    title,
    line: refusalLine(finding) ?? finding.codeReason,
    note: null,
    value: quote === null ? null : hbarText(quote),
    motif: "left",
  };
}

function isStakingWorking(data: IdleHbarData): boolean {
  return data.stakedNodeId !== null && !data.declineReward;
}

function idleRow(finding: Finding, data: IdleHbarData): Pick<FindingView, "title" | "line" | "note" | "value" | "motif"> {
  const title = "Spare HBAR";
  if (data.belowMinimum) {
    return {
      title,
      line: `${hbarAbout(data.idleTinybar)} HBAR spare. Too small to earn back the fee. Native staking is still free.`,
      note: null,
      value: null,
      motif: isStakingWorking(data) ? "working" : "left",
    };
  }
  if (finding.verdict === "do") {
    return {
      title,
      line: `${hbarText(data.idleTinybar)} isn't earning. ${hbarText(data.reserveTinybar)} stays free.`,
      note: null,
      value: `about ${data.nativeRatePct}% a year`,
      motif: "open",
    };
  }
  if (isStakingWorking(data) && data.stakedNodeId !== null) {
    return {
      title,
      line: `Staking to node ${data.stakedNodeId}. No lock. Your HBAR stays in your account.`,
      note: null,
      value: `about ${data.nativeRatePct}% a year`,
      motif: "working",
    };
  }
  return { title, line: refusalLine(finding) ?? finding.codeReason, note: null, value: null, motif: "left" };
}

function nativeStakeRow(finding: Finding, nativeRatePct: string): Pick<FindingView, "title" | "line" | "note" | "value" | "motif"> {
  if (finding.verdict !== "do") {
    return { title: "Not staking", line: refusalLine(finding) ?? finding.codeReason, note: null, value: null, motif: "left" };
  }
  return {
    title: "Not staking",
    line: "No lock. Your HBAR stays in your account.",
    note: null,
    value: `about ${nativeRatePct}% a year`,
    motif: "open",
  };
}

function allowanceRow(finding: Finding, data: AllowanceData): Pick<FindingView, "title" | "line" | "note" | "value" | "motif"> {
  const title = spenderName(data.spender);
  const symbol = data.token === null ? "HBAR" : defang(data.token.symbol);
  const decimals = data.token?.decimals ?? 8;
  const limit = data.unlimited ? "all your" : formatUnits(data.remaining, decimals);

  if (finding.verdict === "do") {
    return {
      title,
      line: `Can still take up to ${limit} ${symbol}.`,
      note: null,
      value: data.reachableTinybar === null ? null : `${hbarAbout(data.reachableTinybar)} HBAR reachable`,
      motif: "open",
    };
  }
  const keptLimit = data.unlimited ? `Unlimited ${symbol}` : `${limit} ${symbol}`;
  if (finding.verdict === "leave" && data.spender.name === "saucerswap_router" && data.lastUseDaysAgo !== null) {
    return { title, line: `Used ${data.lastUseDaysAgo} days ago. Known router.`, note: null, value: keptLimit, motif: "left" };
  }
  return { title, line: refusalLine(finding) ?? finding.codeReason, note: null, value: keptLimit, motif: "left" };
}

function rowOf(finding: Finding): Pick<FindingView, "title" | "line" | "note" | "value" | "motif"> {
  const { data } = finding;
  if (finding.kind === "native_stake" && (data.kind === "native_stake" || data.kind === "idle_hbar")) {
    return nativeStakeRow(finding, data.nativeRatePct);
  }
  switch (data.kind) {
    case "airdrop":
      return airdropRow(finding, data);
    case "idle_hbar":
      return idleRow(finding, data);
    case "native_stake":
      return nativeStakeRow(finding, data.nativeRatePct);
    case "allowance":
      return allowanceRow(finding, data);
  }
}

function riskOf(finding: Finding): string[] {
  const risk = [...finding.risk];
  if (finding.data.kind === "airdrop") {
    const { token } = finding.data;
    const keys = Object.entries(token.keys)
      .filter(([, set]) => set)
      .map(([key]) => key);
    if (!token.reviewed) risk.push("Not reviewed by SaucerSwap");
    if (keys.length > 0) risk.push(`Token keys set: ${keys.join(", ")}`);
  }
  return risk;
}

function rateLineOf(finding: Finding): string | null {
  if (finding.data.kind !== "idle_hbar" || finding.data.hbarx === null) return null;
  return `HBARX grew about ${finding.data.hbarx.ratePct}% a year over the last 30 days. Native staking pays about ${finding.data.nativeRatePct}%. Past growth is not a promise.`;
}

const BASE_UNITS = /^base units \((\d+) decimals\)$/;

function inputValue(finding: Finding, value: string, unit: string): string {
  const baseUnits = BASE_UNITS.exec(unit);
  if (baseUnits?.[1] !== undefined && /^\d+$/.test(value)) {
    const symbol = finding.data.kind === "airdrop" ? ` ${defang(finding.data.token.symbol)}` : "";
    return `${formatUnits(value, Number(baseUnits[1]))}${symbol}`;
  }
  return `${value} ${unit}`.trim();
}

function numbersOf(finding: Finding): NumberRow[] {
  const rows = finding.inputs.map((input) => ({
    label: defang(input.label),
    value: inputValue(finding, input.value, input.unit),
    source: SOURCE_LABEL[input.source],
    readAt: formatTimeUtc(input.readAt),
    mainnetReading: input.network === "mainnet" && finding.network !== "mainnet",
  }));
  const hasHbarxInput = finding.inputs.some((input) => input.source === "stader_contract");
  if (finding.data.kind === "idle_hbar" && finding.data.hbarx !== null && !hasHbarxInput) {
    const { hbarx } = finding.data;
    rows.push({
      label: "HBARX growth, 30 days",
      value: `about ${hbarx.ratePct}% a year`,
      source: SOURCE_LABEL.stader_contract,
      readAt: formatTimeUtc(hbarx.readAt),
      mainnetReading: true,
    });
  }
  return rows;
}

function routeOf(finding: Finding): RouteOption[] {
  return finding.candidates
    .filter((candidate) => candidate.code !== "deposit")
    .toSorted((a, b) => a.safetyRank - b.safetyRank)
    .map((candidate) => ({
      label: candidateLabel(finding, candidate),
      fee: BigInt(candidate.feeTinybar) > 0n ? `Fee about ${hbarAbout(candidate.feeTinybar)} HBAR` : null,
      steps: PLAN_STEPS[candidate.code] ?? [],
    }));
}

function tokenTextOf(finding: Finding): TokenText | null {
  if (finding.data.kind !== "airdrop") return null;
  const { token } = finding.data;
  return { name: defang(token.name), symbol: defang(token.symbol), tokenId: token.tokenId, memo: defang(token.memo) };
}

export function toFindingView(finding: Finding): FindingView {
  return {
    id: finding.id,
    ...rowOf(finding),
    verdict: finding.verdict,
    reason: finding.codeReason,
    numbers: numbersOf(finding),
    rateLine: rateLineOf(finding),
    risk: riskOf(finding),
    route: routeOf(finding),
    routeEmpty: REFUSAL_FOOTER,
    refusalText: refusalLine(finding),
    token: tokenTextOf(finding),
  };
}

export function summaryLine(findings: readonly Finding[]): string {
  const worth = findings.filter((finding) => finding.verdict === "do").length;
  return `${worth} worth doing. ${findings.length - worth} to leave alone.`;
}
