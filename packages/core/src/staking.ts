import { makeCandidate } from "./candidates.ts";
import type { FeeEstimates } from "./fees.ts";
import type { Candidate, NativeStakeData, Verdict } from "./types.ts";
import { toBigInt } from "./units.ts";

/** One entry from `/api/v1/network/nodes`. */
export interface StakingNode {
  nodeId: number;
  declineReward: boolean;
  stakeTinybar: string;
  maxStakeTinybar: string;
}

export type StakeReason = NativeStakeData["reason"];

/** AC7.1: staking to nothing, to a node that declines rewards, or to a node no longer listed. */
export function stakingReason(stakedNodeId: number | null, nodes: readonly StakingNode[]): StakeReason | null {
  if (stakedNodeId === null) return "not_staking";
  const node = nodes.find((n) => n.nodeId === stakedNodeId);
  if (!node) return "node_unlisted";
  return node.declineReward ? "node_declines_rewards" : null;
}

/** AC7.2: rewards not declined, stake below its maximum, lowest stake to maximum ratio; ties go to the lower node ID. */
export function chooseNode(nodes: readonly StakingNode[]): number | null {
  let best: { nodeId: number; stake: bigint; max: bigint } | null = null;
  for (const node of nodes) {
    if (node.declineReward) continue;
    const stake = toBigInt(node.stakeTinybar, "stakeTinybar");
    const max = toBigInt(node.maxStakeTinybar, "maxStakeTinybar");
    if (max <= 0n || stake >= max) continue;
    if (best === null) {
      best = { nodeId: node.nodeId, stake, max };
      continue;
    }
    const left = stake * best.max;
    const right = best.stake * max;
    if (left < right || (left === right && node.nodeId < best.nodeId)) best = { nodeId: node.nodeId, stake, max };
  }
  return best?.nodeId ?? null;
}

export interface NativeStakeInput {
  stakedNodeId: number | null;
  nodes: readonly StakingNode[];
  /** Testnet account with a single key that has proved ownership. Mainnet is never executable (2.0). */
  executable: boolean;
  fees: FeeEstimates;
}

export interface NativeStakeEvaluation {
  verdict: Verdict;
  reason: StakeReason | null;
  proposedNodeId: number | null;
  candidates: Candidate[];
}

export function evaluateNativeStake(input: NativeStakeInput): NativeStakeEvaluation {
  const reason = stakingReason(input.stakedNodeId, input.nodes);
  const proposedNodeId = reason === null ? null : chooseNode(input.nodes);
  const noChange = makeCandidate("native_stake", "no_change", 0n);
  if (!input.executable || proposedNodeId === null) {
    return { verdict: "leave", reason, proposedNodeId, candidates: [noChange] };
  }
  return {
    verdict: "do",
    reason,
    proposedNodeId,
    candidates: [noChange, makeCandidate("native_stake", "native_stake", input.fees.stakingUpdate, { nodeId: String(proposedNodeId) })],
  };
}
