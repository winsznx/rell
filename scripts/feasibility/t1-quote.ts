import { Interface } from "ethers";
import { TESTNET, formatUnits, longZeroAddress, mirror, mirrorCall } from "./lib.ts";

const ROUTER_ABI = new Interface([
  "function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[] amounts)",
]);

interface MirrorToken {
  decimals: string;
  symbol: string;
}

export async function quoteHbarToSauce(tinybarIn: bigint): Promise<bigint> {
  const path = [longZeroAddress(TESTNET.whbar), longZeroAddress(TESTNET.sauce)];
  const data = ROUTER_ABI.encodeFunctionData("getAmountsOut", [tinybarIn, path]);
  const raw = await mirrorCall(longZeroAddress(TESTNET.routerV1), data);
  const [amounts] = ROUTER_ABI.decodeFunctionResult("getAmountsOut", raw) as unknown as [bigint[]];
  const out = amounts.at(-1);
  if (out === undefined) throw new Error("Router returned an empty amounts array");
  return out;
}

async function main(): Promise<void> {
  const sauce = await mirror<MirrorToken>(`/api/v1/tokens/${TESTNET.sauce}`);
  const oneHbar = 100_000_000n;
  const out = await quoteHbarToSauce(oneHbar);
  console.log(`T1 testnet quote at ${new Date().toISOString()}`);
  console.log(`  router ${TESTNET.routerV1}  path WHBAR ${TESTNET.whbar} -> ${sauce.symbol} ${TESTNET.sauce}`);
  console.log(`  1 HBAR -> ${formatUnits(out, Number(sauce.decimals))} ${sauce.symbol} (raw ${out}, ${sauce.decimals} decimals)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
