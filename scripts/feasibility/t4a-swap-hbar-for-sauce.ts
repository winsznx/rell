import {
  ContractExecuteTransaction,
  ContractId,
  Hbar,
  HbarUnit,
  TokenAssociateTransaction,
} from "@hiero-ledger/sdk";
import { Interface } from "ethers";
import { quoteHbarToSauce } from "./t1-quote.ts";
import {
  TESTNET,
  balances,
  formatUnits,
  hashscanTx,
  isAssociated,
  loadAccount,
  longZeroAddress,
  waitForMirrorTx,
} from "./lib.ts";

const ROUTER_ABI = new Interface([
  "function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline) payable returns (uint256[] amounts)",
]);

const SLIPPAGE_BPS = 100n;
const DEADLINE_SECONDS = 180;
const GAS_LIMIT = 300_000;
const SAUCE_DECIMALS = 6;

async function main(): Promise<void> {
  const tinybarIn = BigInt(process.argv[2] ?? "100000000");
  const owner = await loadAccount("OWNER");
  console.log(`T4a owner ${owner.accountId} (${owner.evmAddress})`);

  if (!(await isAssociated(owner.accountId, TESTNET.sauce))) {
    const assoc = await new TokenAssociateTransaction()
      .setAccountId(owner.accountId)
      .setTokenIds([TESTNET.sauce])
      .setTransactionMemo("rell:feasibility-associate")
      .execute(owner.client);
    const receipt = await assoc.getReceipt(owner.client);
    console.log(`  associate SAUCE: ${receipt.status} ${hashscanTx(assoc.transactionId.toString())}`);
  }

  const before = await balances(owner.accountId);
  const quote = await quoteHbarToSauce(tinybarIn);
  const amountOutMin = (quote * (10_000n - SLIPPAGE_BPS)) / 10_000n;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + DEADLINE_SECONDS);
  const path = [longZeroAddress(TESTNET.whbar), longZeroAddress(TESTNET.sauce)];
  const data = ROUTER_ABI.encodeFunctionData("swapExactETHForTokens", [amountOutMin, path, owner.evmAddress, deadline]);

  console.log(`  quote ${formatUnits(quote, SAUCE_DECIMALS)} SAUCE for ${formatUnits(tinybarIn, 8)} HBAR`);
  console.log(`  amountOutMin ${formatUnits(amountOutMin, SAUCE_DECIMALS)} SAUCE, deadline +${DEADLINE_SECONDS}s`);

  const swap = await new ContractExecuteTransaction()
    .setContractId(ContractId.fromString(TESTNET.routerV1.toString()))
    .setGas(GAS_LIMIT)
    .setPayableAmount(Hbar.from(tinybarIn.toString(), HbarUnit.Tinybar))
    .setFunctionParameters(Buffer.from(data.slice(2), "hex"))
    .setTransactionMemo("rell:feasibility-t4a")
    .execute(owner.client);
  const txId = swap.transactionId.toString();
  const receipt = await swap.getReceipt(owner.client);
  const record = await waitForMirrorTx(txId);
  const after = await balances(owner.accountId);
  const received = after.token(TESTNET.sauce) - before.token(TESTNET.sauce);

  console.log(`  swap status ${receipt.status} (mirror: ${record.result})`);
  console.log(`  SAUCE received ${formatUnits(received, SAUCE_DECIMALS)}, minimum ${formatUnits(amountOutMin, SAUCE_DECIMALS)}`);
  console.log(`  fee charged ${formatUnits(BigInt(record.charged_tx_fee), 8)} HBAR`);
  console.log(`  ${hashscanTx(txId)}`);

  if (record.result !== "SUCCESS" || received < amountOutMin) {
    throw new Error("T4a failed its pass condition");
  }
  console.log("T4a PASS");
  owner.client.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
