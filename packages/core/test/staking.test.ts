import { describe, expect, it } from "vitest";
import { DEFAULT_FEES } from "../src/fees.ts";
import { chooseNode, evaluateNativeStake, stakingReason, type StakingNode } from "../src/staking.ts";
import { HBAR } from "./fixtures.ts";

const node = (nodeId: number, stake: bigint, max: bigint, declineReward = false): StakingNode => ({
  nodeId,
  declineReward,
  stakeTinybar: (stake * HBAR).toString(),
  maxStakeTinybar: (max * HBAR).toString(),
});

const NODES = [node(3, 30n, 100n), node(4, 10n, 100n, true), node(5, 45n, 200n), node(6, 100n, 100n), node(7, 20n, 50n)];

describe("stakingReason (AC7.1)", () => {
  it("proposes when staking to nothing, a declining node, or an unlisted node", () => {
    expect(stakingReason(null, NODES)).toBe("not_staking");
    expect(stakingReason(4, NODES)).toBe("node_declines_rewards");
    expect(stakingReason(99, NODES)).toBe("node_unlisted");
    expect(stakingReason(3, NODES)).toBeNull();
  });
});

describe("chooseNode (AC7.2)", () => {
  it("picks the lowest stake to max ratio among rewarding nodes below max", () => {
    expect(chooseNode(NODES)).toBe(5);
  });

  it("breaks ties on the lower node ID and skips full or zero-max nodes", () => {
    expect(chooseNode([node(9, 10n, 100n), node(8, 20n, 200n), node(1, 0n, 0n)])).toBe(8);
    expect(chooseNode([node(6, 100n, 100n), node(4, 1n, 100n, true)])).toBeNull();
  });
});

describe("evaluateNativeStake", () => {
  it("offers no_change and native_stake to an executable account", () => {
    const result = evaluateNativeStake({ stakedNodeId: null, nodes: NODES, executable: true, fees: DEFAULT_FEES });
    expect(result.verdict).toBe("do");
    expect(result.candidates.map((c) => [c.code, c.safetyRank, c.params.nodeId])).toEqual([
      ["no_change", 0, undefined],
      ["native_stake", 1, "5"],
    ]);
    expect(result.candidates[1]?.feeTinybar).toBe("470000");
  });

  it("offers only no_change when not executable, already staking well, or no node fits", () => {
    expect(evaluateNativeStake({ stakedNodeId: null, nodes: NODES, executable: false, fees: DEFAULT_FEES }).candidates).toHaveLength(1);
    expect(evaluateNativeStake({ stakedNodeId: 3, nodes: NODES, executable: true, fees: DEFAULT_FEES }).verdict).toBe("leave");
    expect(evaluateNativeStake({ stakedNodeId: null, nodes: [], executable: true, fees: DEFAULT_FEES }).proposedNodeId).toBeNull();
  });
});
