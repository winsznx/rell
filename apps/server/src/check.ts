import { createHash } from "node:crypto";
import {
  type AirdropData,
  type AllowanceData,
  type CheckResult,
  DEFAULT_LIMITS,
  type FeeEstimates,
  type Finding,
  type IdleHbarData,
  type Network,
  type OwnerLimits,
  type ReviewedToken,
  SPENDERS_BY_NETWORK,
  type SourceName,
  type SourceState,
  type SourcedValue,
  type SpendEntry,
  type StakingNode,
  type TokenFacts,
  evaluateAirdrop,
  evaluateAllowance,
  evaluateIdle,
  evaluateNativeStake,
  feeEstimates,
  formatBps,
  formatHbar,
  renderRefusal,
} from "@rell/core";
import {
  type HbarxReading,
  type MirrorAccount,
  MirrorClient,
  type MirrorPendingAirdrop,
  type MirrorToken,
  NotFoundError,
  type SaucerSwapListing,
  quoteV1,
  readHbarx,
  registryFor,
  sampleFeeMedians,
  saucerswapTokens,
  secondPriceDiffBps,
  v1PoolAgainstHbar,
} from "@rell/hedera";

type SourceKey = keyof CheckResult["sources"];

export interface CheckOptions {
  network: Network;
  limits?: OwnerLimits;
  spendLedger?: readonly SpendEntry[];
  committedTinybar?: bigint;
  /**
   * Whether code-allowed options are listed. Defaults to true on testnet for single-key accounts.
   * Listing an option never lets anyone sign: approval still needs a verified owner session.
   */
  executable?: boolean;
  now?: number;
}

const DAY_S = 86_400;

function findingId(network: Network, accountId: string, fingerprint: string): string {
  return `f_${createHash("sha256").update(`${network}:${accountId}:${fingerprint}`).digest("hex").slice(0, 16)}`;
}

function keyTypeOf(account: MirrorAccount): CheckResult["keyType"] {
  const type = account.key?._type;
  if (!type) return "NONE";
  if (type === "ED25519" || type === "ECDSA_SECP256K1") return type;
  return "KEY_LIST";
}

function hasKey(value: unknown): boolean {
  return value != null;
}

function tokenFactsFrom(token: MirrorToken, listing: SaucerSwapListing | undefined): TokenFacts {
  const fees = token.custom_fees;
  return {
    tokenId: token.token_id,
    name: token.name,
    symbol: token.symbol,
    memo: token.memo,
    decimals: Number(token.decimals),
    reviewed: listing?.reviewed ?? false,
    deleted: token.deleted,
    paused: token.pause_status === "PAUSED",
    hasCustomFees: (fees.fixed_fees?.length ?? 0) + (fees.fractional_fees?.length ?? 0) + (fees.royalty_fees?.length ?? 0) > 0 || (listing?.feeOnTransfer ?? false),
    keys: {
      admin: hasKey(token.admin_key),
      supply: hasKey(token.supply_key),
      freeze: hasKey(token.freeze_key),
      wipe: hasKey(token.wipe_key),
      pause: hasKey(token.pause_key),
      kyc: hasKey(token.kyc_key),
    },
  };
}

class Sources {
  readonly state: CheckResult["sources"] = { account: "ok", airdrops: "ok", allowances: "ok", tokens: "ok", pools: "ok", quotes: "ok", staking: "ok" };

  async run<T>(key: SourceKey, fallback: T, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof NotFoundError) throw error;
      this.state[key] = "down" satisfies SourceState;
      return fallback;
    }
  }
}

function sourced(label: string, value: string, unit: string, source: SourceName, network: Network, readAt: string): SourcedValue {
  return { label, value, unit, source, network, readAt };
}

function hbarText(tinybar: bigint | string): string {
  return formatHbar(BigInt(tinybar), "exact");
}

interface AirdropGroup {
  tokenId: string;
  isNft: boolean;
  amount: bigint;
  serials: number[];
  senders: Map<string, bigint>;
}

function groupAirdrops(items: MirrorPendingAirdrop[]): AirdropGroup[] {
  const groups = new Map<string, AirdropGroup>();
  for (const item of items) {
    const group: AirdropGroup = groups.get(item.token_id) ?? { tokenId: item.token_id, isNft: item.serial_number != null, amount: 0n, serials: [], senders: new Map<string, bigint>() };
    if (item.serial_number != null) {
      group.serials.push(item.serial_number);
      group.amount += 1n;
      group.senders.set(item.sender_id, (group.senders.get(item.sender_id) ?? 0n) + 1n);
    } else {
      group.amount += BigInt(item.amount);
      group.senders.set(item.sender_id, (group.senders.get(item.sender_id) ?? 0n) + BigInt(item.amount));
    }
    groups.set(item.token_id, group);
  }
  return [...groups.values()];
}

function largestOutflow(accountId: string, transactions: Awaited<ReturnType<MirrorClient["transactionsSince"]>>): bigint {
  let largest = 0n;
  for (const tx of transactions) {
    if (tx.result !== "SUCCESS") continue;
    const own = tx.transfers.find((t) => t.account === accountId);
    if (!own || own.amount >= 0) continue;
    const paidFee = tx.transaction_id.startsWith(`${accountId}-`) ? BigInt(tx.charged_tx_fee) : 0n;
    const out = -BigInt(own.amount) - paidFee;
    if (out > largest) largest = out;
  }
  return largest;
}

function lastUseDays(accountId: string, spender: string, transactions: Awaited<ReturnType<MirrorClient["transactionsSince"]>>, now: number): number | null {
  const hit = transactions.find((tx) => tx.result === "SUCCESS" && tx.entity_id === spender && tx.transaction_id.startsWith(`${accountId}-`));
  if (!hit) return null;
  return Math.floor((now / 1000 - Number(hit.consensus_timestamp.split(".")[0])) / DAY_S);
}

const AIRDROP_REASON: Record<string, string> = {
  claim_swap: "Deep pool. Selling moves the price under {impact}%, and the sale far outweighs the fees.",
  claim_keep: "Reviewed token. Claiming costs about {claimFee} HBAR.",
  leave: "Fees would eat it.",
};

export async function checkAccount(accountId: string, options: CheckOptions): Promise<CheckResult> {
  const network = options.network;
  const registry = registryFor(network);
  const mirror = new MirrorClient(network);
  const now = options.now ?? Date.now();
  const readAt = new Date(now).toISOString();
  const limits = options.limits ?? DEFAULT_LIMITS;
  const ledger = options.spendLedger ?? [];
  const sources = new Sources();

  let account: MirrorAccount;
  try {
    account = await mirror.account(accountId);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return { accountId, network, checkedAt: readAt, exists: false, keyType: null, evmAddress: null, balanceTinybar: null, maxAutoAssociations: null, stakedNodeId: null, declineReward: null, findings: [], sources: sources.state, readOnly: network === "mainnet" };
    }
    throw error;
  }

  const keyType = keyTypeOf(account);
  const executable = (options.executable ?? true) && network === "testnet" && (keyType === "ED25519" || keyType === "ECDSA_SECP256K1");
  const sinceS = Math.floor(now / 1000) - 90 * DAY_S;

  const [pending, cryptoAllowances, tokenAllowances, nftAllowances, listings, transactions, nodes, nativeRatePct, feeMedians] = await Promise.all([
    sources.run("airdrops", [] as MirrorPendingAirdrop[], () => mirror.pendingAirdrops(accountId)),
    sources.run("allowances", [] as Awaited<ReturnType<MirrorClient["cryptoAllowances"]>>, () => mirror.cryptoAllowances(accountId)),
    sources.run("allowances", [] as Awaited<ReturnType<MirrorClient["tokenAllowances"]>>, () => mirror.tokenAllowances(accountId)),
    sources.run("allowances", [] as Awaited<ReturnType<MirrorClient["nftAllowances"]>>, () => mirror.nftAllowances(accountId)),
    sources.run("tokens", new Map<string, SaucerSwapListing>(), () => saucerswapTokens(network)),
    sources.run("account", [] as Awaited<ReturnType<MirrorClient["transactionsSince"]>>, () => mirror.transactionsSince(accountId, sinceS, 5)),
    sources.run("staking", [] as Awaited<ReturnType<MirrorClient["nodes"]>>, () => mirror.nodes()),
    sources.run("staking", null as number | null, () => mirror.nativeRewardRatePct()),
    sources.run("account", {}, () => sampleFeeMedians(mirror)),
  ]);
  const fees: FeeEstimates = feeEstimates(feeMedians);
  const reviewedTokens: ReviewedToken[] = [...listings.values()].filter((l) => l.reviewed).map((l) => ({ tokenId: l.tokenId, symbol: l.symbol, name: l.name }));
  const findings: Finding[] = [];
  const balance = BigInt(account.balance.balance);
  const tokenBalances = new Map(account.balance.tokens.map((t) => [t.token_id, BigInt(t.balance)]));

  for (const group of groupAirdrops(pending)) {
    const token = await sources.run("tokens", null as MirrorToken | null, () => mirror.token(group.tokenId));
    if (!token) continue;
    const listing = listings.get(group.tokenId);
    const facts = tokenFactsFrom(token, listing);
    const senders: AirdropData["senders"] = [];
    for (const [senderId, amount] of group.senders) {
      const held = group.isNft ? null : await sources.run("tokens", null as bigint | null, () => mirror.tokenBalance(group.tokenId, senderId));
      senders.push({ accountId: senderId, amount: amount.toString(), senderHolds: held === null ? null : held >= amount });
    }
    const pool = group.isNft ? null : await sources.run("pools", null, () => v1PoolAgainstHbar(network, group.tokenId));
    const quote = pool && !group.isNft ? await sources.run("quotes", null as bigint | null, () => quoteV1(mirror, group.amount, [group.tokenId, registry.whbarToken])) : null;
    const secondDiff = quote !== null && !group.isNft ? await sources.run("quotes", null as number | null, () => secondPriceDiffBps(mirror, network, group.tokenId, group.amount, facts.decimals, quote)) : null;
    const evaluation = evaluateAirdrop({
      network,
      token: facts,
      isNft: group.isNft,
      senders,
      serialNumbers: group.serials,
      listed: listing !== undefined,
      pool,
      quoteTinybar: quote?.toString() ?? null,
      secondPriceDiffBps: secondDiff,
      reviewedTokens,
      fees,
      limits,
      spendLedger: ledger,
      now,
    });
    const fingerprint = `airdrop:${group.tokenId}`;
    const inputs: SourcedValue[] = [
      sourced("Amount waiting", group.isNft ? String(group.serials.length) : group.amount.toString(), group.isNft ? "NFTs" : `base units (${facts.decimals} decimals)`, "mirror_node", network, readAt),
      sourced("Reviewed by SaucerSwap", facts.reviewed ? "yes" : "no", "", "saucerswap_api", network, readAt),
    ];
    if (pool) inputs.push(sourced("Pool HBAR side", hbarText(pool.reserveHbarTinybar), "HBAR", "saucerswap_api", network, readAt));
    if (quote !== null) inputs.push(sourced("Router quote for the full amount", hbarText(quote), "HBAR", "saucerswap_router", network, readAt));
    if (secondDiff !== null) inputs.push(sourced("Gap to GeckoTerminal price", formatBps(secondDiff), "%", "geckoterminal", network, readAt));
    if (evaluation.priceImpactBps !== null) inputs.push(sourced("Price move from selling", formatBps(evaluation.priceImpactBps), "%", "saucerswap_router", network, readAt));
    inputs.push(sourced("Fees to claim, approve and sell", hbarText(fees.claim + fees.approve + fees.swapTokenToHbar), "HBAR", "mirror_node", network, readAt));
    const risk: string[] = [];
    if (evaluation.notes.includes("not_reviewed")) risk.push("Not reviewed by SaucerSwap.");
    if (evaluation.notes.includes("control_keys")) risk.push("The token issuer can freeze, wipe, pause or require KYC.");
    if (evaluation.notes.includes("price_exposure")) risk.push("Holding is price exposure.");
    const best = evaluation.candidates.find((c) => c.code === "claim_swap") ?? evaluation.candidates.find((c) => c.code === "claim_keep");
    const codeReason = evaluation.refusal
      ? renderRefusal(evaluation.refusal)
      : (AIRDROP_REASON[best?.code ?? "leave"] ?? "")
          .replace("{impact}", formatBps(Math.max(1, evaluation.priceImpactBps ?? 1)))
          .replace("{claimFee}", hbarText(fees.claim));
    findings.push({
      id: findingId(network, accountId, fingerprint),
      accountId,
      network,
      kind: "airdrop",
      fingerprint,
      verdict: evaluation.verdict,
      refusal: evaluation.refusal,
      candidates: executable ? evaluation.candidates : [],
      codeReason,
      inputs,
      risk,
      data: {
        kind: "airdrop",
        token: facts,
        amount: group.amount.toString(),
        senders,
        serialNumbers: group.serials,
        isNft: group.isNft,
        pool,
        quoteTinybar: quote?.toString() ?? null,
        priceImpactBps: evaluation.priceImpactBps,
        secondPriceDiffBps: secondDiff,
      },
    });
  }

  const spenderRegistry = SPENDERS_BY_NETWORK[network];
  const allowanceRows: { type: AllowanceData["allowanceType"]; spender: string; tokenId: string | null; remaining: bigint; unlimited: boolean }[] = [
    ...cryptoAllowances.filter((a) => a.amount > 0).map((a) => ({ type: "hbar" as const, spender: a.spender, tokenId: null, remaining: BigInt(a.amount), unlimited: false })),
    ...tokenAllowances.filter((a) => a.amount > 0).map((a) => ({ type: "token" as const, spender: a.spender, tokenId: a.token_id, remaining: BigInt(a.amount), unlimited: BigInt(a.amount_granted) >= 2n ** 62n })),
    ...nftAllowances.filter((a) => a.approved_for_all).map((a) => ({ type: "nft_all" as const, spender: a.spender, tokenId: a.token_id, remaining: 0n, unlimited: true })),
  ];
  for (const row of allowanceRows) {
    const token = row.tokenId ? await sources.run("tokens", null as MirrorToken | null, () => mirror.token(row.tokenId as string)) : null;
    const ownerBalance = row.type === "hbar" ? balance : (tokenBalances.get(row.tokenId ?? "") ?? 0n);
    const reachableUnits = row.type === "nft_all" ? ownerBalance : row.remaining < ownerBalance ? row.remaining : ownerBalance;
    let tokenPrice: { tinybarPerToken: string; decimals: number } | null = null;
    if (row.type === "token" && token && reachableUnits > 0n) {
      const whole = 10n ** BigInt(token.decimals);
      const pool = await sources.run("pools", null, () => v1PoolAgainstHbar(network, token.token_id));
      const perToken = pool ? await sources.run("quotes", null as bigint | null, () => quoteV1(mirror, whole, [token.token_id, registry.whbarToken])) : null;
      if (perToken !== null) tokenPrice = { tinybarPerToken: perToken.toString(), decimals: Number(token.decimals) };
    }
    const evaluation = evaluateAllowance({
      allowanceType: row.type,
      spenderId: row.spender,
      registry: spenderRegistry,
      remaining: row.remaining.toString(),
      unlimited: row.unlimited,
      ownerBalance: ownerBalance.toString(),
      tokenPrice,
      lastUseDaysAgo: lastUseDays(accountId, row.spender, transactions, now),
      fees,
    });
    const fingerprint = `allowance:${row.type}:${row.spender}:${row.tokenId ?? "hbar"}`;
    const symbol = row.type === "hbar" ? "HBAR" : (token?.symbol ?? row.tokenId ?? "");
    findings.push({
      id: findingId(network, accountId, fingerprint),
      accountId,
      network,
      kind: "allowance",
      fingerprint,
      verdict: evaluation.verdict,
      refusal: null,
      candidates: executable ? evaluation.candidates : [],
      codeReason: evaluation.notes.includes("not_worth_fee")
        ? `Not worth ${hbarText(fees.revoke)} HBAR today. It can spend this token if you receive it again.`
        : evaluation.spender.name === "unknown"
          ? `Unknown spender can take up to ${row.type === "hbar" ? hbarText(reachableUnits) : reachableUnits.toString()} ${symbol}.`
          : `${evaluation.spender.label} can still take up to ${row.type === "hbar" ? hbarText(row.remaining) : row.remaining.toString()} ${symbol}.`,
      inputs: [
        sourced("Allowance remaining", row.type === "hbar" ? hbarText(row.remaining) : row.remaining.toString(), row.type === "hbar" ? "HBAR" : "base units", "mirror_node", network, readAt),
        sourced("Your balance of it", row.type === "hbar" ? hbarText(ownerBalance) : ownerBalance.toString(), row.type === "hbar" ? "HBAR" : "base units", "mirror_node", network, readAt),
        sourced("Reachable value", evaluation.reachableTinybar === null ? "unknown" : hbarText(evaluation.reachableTinybar), "HBAR", tokenPrice ? "saucerswap_router" : "mirror_node", network, readAt),
        sourced("Revoke fee", hbarText(fees.revoke), "HBAR", "mirror_node", network, readAt),
      ],
      risk: evaluation.notes.includes("large_limit") ? ["The limit is large. It matters again if you receive this token."] : [],
      data: {
        kind: "allowance",
        allowanceType: row.type,
        spender: evaluation.spender,
        token: token ? { tokenId: token.token_id, symbol: token.symbol, decimals: Number(token.decimals) } : null,
        remaining: row.remaining.toString(),
        unlimited: row.unlimited,
        reachableTinybar: evaluation.reachableTinybar,
        lastUseDaysAgo: lastUseDays(accountId, row.spender, transactions, now),
      },
    });
  }

  const stakingNodes: StakingNode[] = nodes.map((n) => ({ nodeId: n.node_id, declineReward: n.decline_reward, stakeTinybar: String(n.stake), maxStakeTinybar: String(n.max_stake) }));
  if (nativeRatePct !== null && stakingNodes.length > 0) {
    const hbarx = network === "mainnet" || sources.state.staking === "ok" ? await sources.run("staking", null as HbarxReading | null, () => readHbarx()) : null;
    const outflow = largestOutflow(accountId, transactions.filter((t) => Number(t.consensus_timestamp.split(".")[0]) >= now / 1000 - 30 * DAY_S));
    const idle = evaluateIdle({
      network,
      executable,
      balanceTinybar: balance.toString(),
      largestOutflow30dTinybar: outflow.toString(),
      committedTinybar: (options.committedTinybar ?? 0n).toString(),
      limits,
      spendLedger: ledger,
      now,
      fees,
      stakedNodeId: account.staked_node_id,
      nodes: stakingNodes,
      hbarx: null,
    });
    const nativeRateText = nativeRatePct.toFixed(2);
    const notStaking = idle.staking.reason !== null;
    const noNode = notStaking && idle.staking.proposedNodeId === null;
    const idleTinybar = BigInt(idle.idleTinybar);
    if (idleTinybar > 0n || notStaking) {
      const fingerprint = "idle_hbar";
      const data: IdleHbarData = {
        kind: "idle_hbar",
        balanceTinybar: balance.toString(),
        reserveTinybar: idle.reserveTinybar,
        idleTinybar: idle.idleTinybar,
        largestOutflow30dTinybar: outflow.toString(),
        stakedNodeId: account.staked_node_id,
        declineReward: account.decline_reward,
        nativeRatePct: nativeRateText,
        proposedNodeId: idle.staking.proposedNodeId,
        hbarx: hbarx ? { network: "mainnet", ratePct: hbarx.ratePct, exchangeRate: hbarx.exchangeRate, readAt: hbarx.readAt } : null,
        belowMinimum: idle.belowMinimum,
      };
      const inputs: SourcedValue[] = [
        sourced("Balance", hbarText(balance), "HBAR", "mirror_node", network, readAt),
        sourced("Largest single payment out, last 30 days", hbarText(outflow), "HBAR", "mirror_node", network, readAt),
        sourced("Reserve kept free", hbarText(idle.reserveTinybar), "HBAR", "owner_limits", network, readAt),
        sourced("Native staking reward rate", nativeRateText, "% a year", "mirror_node", network, readAt),
        sourced("Staking update fee", hbarText(fees.stakingUpdate), "HBAR", "mirror_node", network, readAt),
      ];
      if (hbarx) inputs.push(sourced("HBARX 30 day growth (mainnet reading)", hbarx.ratePct, "% a year", "stader_contract", "mainnet", hbarx.readAt));
      findings.push({
        id: findingId(network, accountId, fingerprint),
        accountId,
        network,
        kind: idleTinybar > 0n ? "idle_hbar" : "native_stake",
        fingerprint,
        verdict: idle.verdict,
        refusal: idle.refusal,
        candidates: executable ? idle.candidates : [],
        codeReason: noNode
          ? `Every ${network} node is full or declines rewards. Staking would earn nothing.`
          : outflow > 0n
          ? `You sent up to ${hbarText(outflow)} HBAR at once this month, so I keep one and a half times that.`
          : `Native staking keeps every HBAR in your account and pays about ${nativeRateText}% a year.`,
        inputs,
        risk: ["Rewards start after a full day staked."],
        data: idleTinybar > 0n
          ? data
          : { kind: "native_stake", stakedNodeId: account.staked_node_id, reason: idle.staking.reason ?? "not_staking", proposedNodeId: idle.staking.proposedNodeId, nativeRatePct: nativeRateText },
      });
    }
  }

  return {
    accountId,
    network,
    checkedAt: readAt,
    exists: !account.deleted,
    keyType,
    evmAddress: account.evm_address,
    balanceTinybar: balance.toString(),
    maxAutoAssociations: account.max_automatic_token_associations,
    stakedNodeId: account.staked_node_id,
    declineReward: account.decline_reward,
    findings,
    sources: sources.state,
    readOnly: network === "mainnet",
  };
}
