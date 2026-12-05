import { type Candidate, type Finding, NETWORK_IDS } from "@rell/core";
import type { RevokeEntry, StepExpectation } from "./index.ts";

/**
 * The steps a chosen candidate needs, each one owner-signed (PRD 10.3). Derived only from what
 * the card shows plus fixed contract IDs, so the browser and the server reach the same answer.
 * Returns an empty list for options that send nothing.
 */
export function planFor(finding: Finding, candidate: Candidate): StepExpectation[] {
  const ids = NETWORK_IDS[finding.network];
  const data = finding.data;
  switch (candidate.code) {
    case "claim_swap": {
      if (data.kind !== "airdrop") return [];
      const { tokenId, amountIn, amountOutMin, senders } = candidate.params;
      if (!tokenId || !amountIn || !amountOutMin || !senders) throw new Error("claim_swap candidate is missing parameters");
      return [
        { kind: "claim", airdrops: senders.split(",").map((senderId) => ({ senderId, tokenId })) },
        { kind: "approve", tokenId, spender: ids.routerV1, amount: amountIn },
        { kind: "swap", router: ids.routerV1, tokenIn: tokenId, whbar: ids.whbarToken, amountIn, minOut: amountOutMin },
      ];
    }
    case "claim_keep": {
      if (data.kind !== "airdrop") return [];
      const { tokenId, senders } = candidate.params;
      if (!tokenId || !senders) throw new Error("claim_keep candidate is missing parameters");
      if (data.isNft) {
        return [{ kind: "claim", airdrops: data.serialNumbers.slice(0, 10).map((serial) => ({ senderId: senders.split(",")[0] ?? "", tokenId, serial })) }];
      }
      return [{ kind: "claim", airdrops: senders.split(",").map((senderId) => ({ senderId, tokenId })) }];
    }
    case "native_stake": {
      const nodeId = Number(candidate.params.nodeId);
      if (!Number.isInteger(nodeId)) throw new Error("native_stake candidate has no node");
      return [{ kind: "stake", nodeId }];
    }
    case "revoke": {
      if (data.kind !== "allowance") return [];
      const spender = data.spender.accountId;
      const entry: RevokeEntry =
        data.allowanceType === "hbar"
          ? { type: "hbar", spender }
          : data.allowanceType === "token"
            ? { type: "token", spender, tokenId: data.token?.tokenId ?? "" }
            : { type: "nft_all", spender, tokenId: data.token?.tokenId ?? "" };
      return [{ kind: "revoke", entries: [entry] }];
    }
    case "leave":
    case "keep":
    case "no_change":
    case "no_deposit":
    case "deposit":
      return [];
  }
}

export function stepName(expectation: StepExpectation): string {
  switch (expectation.kind) {
    case "claim":
      return "Claim";
    case "associate":
      return "Add token";
    case "approve":
      return "Approve exact amount";
    case "swap":
      return "Swap";
    case "revoke":
      return "Revoke";
    case "stake":
      return "Stake";
  }
}
