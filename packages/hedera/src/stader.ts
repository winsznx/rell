import { Interface } from "ethers";
import { MirrorClient } from "./mirror.ts";
import { longZero, registryFor } from "./registry.ts";

const STADER = new Interface([
  "function getExchangeRate() view returns (uint256)",
  "function paused() view returns (bool)",
]);

export interface HbarxReading {
  network: "mainnet";
  /** HBAR per HBARX, 8 decimals, as returned by getExchangeRate(). */
  exchangeRate: string;
  exchangeRate30dAgo: string;
  /** 30 day growth annualized, percent with two decimals. */
  ratePct: string;
  paused: boolean;
  readAt: string;
}

async function blockAt(mirror: MirrorClient, unixSeconds: number): Promise<number> {
  const body = await mirror.get<{ blocks: { number: number }[] }>(
    `/api/v1/blocks?timestamp=lte:${unixSeconds}.000000000&order=desc&limit=1`,
  );
  const block = body.blocks[0];
  if (!block) throw new Error("No block found for timestamp");
  return block.number;
}

/**
 * HBARX comparison. PRD 2.0: Stader has no active testnet deployment, so this is always
 * a mainnet reading, shown with that label and never offered as an action.
 */
export async function readHbarx(): Promise<HbarxReading> {
  const mirror = new MirrorClient("mainnet");
  const stader = registryFor("mainnet").stader;
  if (!stader) throw new Error("Mainnet registry has no Stader entry");
  const to = longZero(stader.staking);
  const rateCall = STADER.encodeFunctionData("getExchangeRate");
  const thirtyDaysAgo = Math.floor(Date.now() / 1000) - 30 * 86_400;
  const [nowRaw, pausedRaw, pastBlock] = await Promise.all([
    mirror.contractCall(to, rateCall),
    mirror.contractCall(to, STADER.encodeFunctionData("paused")),
    blockAt(mirror, thirtyDaysAgo),
  ]);
  const pastRaw = await mirror.contractCall(to, rateCall, { block: `0x${pastBlock.toString(16)}` });
  const now = STADER.decodeFunctionResult("getExchangeRate", nowRaw)[0] as bigint;
  const past = STADER.decodeFunctionResult("getExchangeRate", pastRaw)[0] as bigint;
  const paused = STADER.decodeFunctionResult("paused", pausedRaw)[0] as boolean;
  const growthBps = past === 0n ? 0n : ((now - past) * 10_000n * 365n) / (past * 30n);
  return {
    network: "mainnet",
    exchangeRate: now.toString(),
    exchangeRate30dAgo: past.toString(),
    ratePct: (Number(growthBps) / 100).toFixed(2),
    paused,
    readAt: new Date().toISOString(),
  };
}
