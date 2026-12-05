import {
  AccountAllowanceApproveTransaction,
  ContractExecuteTransaction,
  ContractId,
} from "@hiero-ledger/sdk";
import { Interface } from "ethers";
import {
  TESTNET,
  balances,
  formatUnits,
  hashscanTx,
  loadAccount,
  longZeroAddress,
  mirror,
  waitForMirrorTx,
} from "./lib.ts";

const ROUTER_ABI = new Interface([
  "function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[] amounts)",
  "function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline) returns (uint256[] amounts)",
]);

const SLIPPAGE_BPS = 100n;
const DEADLINE_SECONDS = 180;
const GAS_LIMIT = 1_120_000;
const SAUCE_DECIMALS = 6;

interface TokenAllowances {
  allowances: { spender: string; token_id: string; amount: number }[];
}

async function simulate(from: string, data: string): Promise<{ ok: boolean; detail: string }> {
  const res = await fetch(`${TESTNET.mirror}/api/v1/contracts/call`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ from, to: longZeroAddress(TESTNET.routerV1), data, estimate: true, gas: GAS_LIMIT }),
  });
  return { ok: res.ok, detail: await res.text() };
}

async function routerAllowance(owner: string): Promise<bigint> {
  const body = await mirror<TokenAllowances>(`/api/v1/accounts/${owner}/allowances/tokens?spender.id=${TESTNET.routerV1}&token.id=${TESTNET.sauce}`);
  return BigInt(body.allowances[0]?.amount ?? 0);
}

async function main(): Promise<void> {
  const owner = await loadAccount("DEMO_OWNER");
  const before = await balances(owner.accountId);
  const amountIn = before.token(TESTNET.sauce);
  if (amountIn === 0n) throw new Error("Owner holds no SAUCE. Run t2 and t3 first.");

  const path = [longZeroAddress(TESTNET.sauce), longZeroAddress(TESTNET.whbar)];
  const quoteRaw = await (await fetch(`${TESTNET.mirror}/api/v1/contracts/call`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ to: longZeroAddress(TESTNET.routerV1), data: ROUTER_ABI.encodeFunctionData("getAmountsOut", [amountIn, path]) }),
  })).json() as { result: string };
  const [amounts] = ROUTER_ABI.decodeFunctionResult("getAmountsOut", quoteRaw.result) as unknown as [bigint[]];
  const quote = amounts.at(-1) ?? 0n;
  const amountOutMin = (quote * (10_000n - SLIPPAGE_BPS)) / 10_000n;
  console.log(`T4 owner ${owner.accountId} sells ${formatUnits(amountIn, SAUCE_DECIMALS)} SAUCE`);
  console.log(`  quote ${formatUnits(quote, 8)} HBAR, amountOutMin ${formatUnits(amountOutMin, 8)} HBAR`);

  const approve = await new AccountAllowanceApproveTransaction()
    .approveTokenAllowance(TESTNET.sauce, owner.accountId, TESTNET.routerV1, Number(amountIn))
    .setTransactionMemo("rell:feasibility-t4-approve")
    .execute(owner.client);
  const approveId = approve.transactionId.toString();
  await approve.getReceipt(owner.client);
  const approveRecord = await waitForMirrorTx(approveId);
  await new Promise((r) => setTimeout(r, 4_000));
  console.log(`  approve exact ${formatUnits(amountIn, SAUCE_DECIMALS)} SAUCE to router: ${approveRecord.result}, fee ${formatUnits(BigInt(approveRecord.charged_tx_fee), 8)} HBAR ${hashscanTx(approveId)}`);
  console.log(`  router allowance reads ${formatUnits(await routerAllowance(owner.accountId.toString()), SAUCE_DECIMALS)} SAUCE`);

  const deadline = BigInt(Math.floor(Date.now() / 1000) + DEADLINE_SECONDS);
  const data = ROUTER_ABI.encodeFunctionData("swapExactTokensForETH", [amountIn, amountOutMin, path, owner.evmAddress, deadline]);
  const sim = await simulate(owner.evmAddress, data);
  console.log(`  simulation ${sim.ok ? "ok" : "FAILED"}: ${sim.detail.slice(0, 120)}`);
  if (!sim.ok) throw new Error("Simulation failed, not sending");

  const swap = await new ContractExecuteTransaction()
    .setContractId(ContractId.fromString(TESTNET.routerV1.toString()))
    .setGas(GAS_LIMIT)
    .setFunctionParameters(Buffer.from(data.slice(2), "hex"))
    .setTransactionMemo("rell:feasibility-t4")
    .execute(owner.client);
  const swapId = swap.transactionId.toString();
  const receipt = await swap.getReceipt(owner.client);
  const record = await waitForMirrorTx(swapId);
  await new Promise((r) => setTimeout(r, 4_000));
  const after = await balances(owner.accountId);
  const fee = BigInt(record.charged_tx_fee);
  const approveFee = BigInt(approveRecord.charged_tx_fee);
  const received = after.tinybar - before.tinybar + fee + approveFee;
  const allowanceAfter = await routerAllowance(owner.accountId.toString());

  console.log(`  swap ${receipt.status} (mirror ${record.result}), fee ${formatUnits(fee, 8)} HBAR ${hashscanTx(swapId)}`);
  console.log(`  HBAR received ${formatUnits(received, 8)}, minimum ${formatUnits(amountOutMin, 8)}`);
  console.log(`  router allowance after swap: ${allowanceAfter}`);
  if (record.result !== "SUCCESS" || received < amountOutMin || allowanceAfter !== 0n) throw new Error("T4 failed its pass condition");
  console.log("T4 PASS");
  owner.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
