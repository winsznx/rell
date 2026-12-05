import { PrivateKey } from "@hiero-ledger/sdk";
import type { AuthChallenge, BuiltStep, DecisionsResponse, LimitsChallenge, LimitsResponse, OwnerLimits, ScanResponse, StepResult } from "@rell/core";
import { signMessageLikeWallet, signTransactionLikeWallet } from "@rell/hedera";
import { verifyTransactionBytes, planFor, type VerifyContext } from "@rell/verify";
import { requireEnv } from "../feasibility/lib.ts";

/**
 * Drives the real Rell API as the builder's demo owner, signing locally the way a wallet would.
 * This is the test signer path from PRD 21 (T-E2E-1) and D3's last-resort CLI signer.
 *
 *   pnpm exec tsx ops/drive.ts scan
 *   pnpm exec tsx ops/drive.ts choose <decisionId> <candidateId>
 *   pnpm exec tsx ops/drive.ts approve <decisionId>
 *   pnpm exec tsx ops/drive.ts limits <perActionHbar> <perDayHbar> <keepHbar> <maxMoveBps> <maxShortfallBps>
 */
const API = process.env.RELL_API ?? "http://localhost:8787";
const owner = requireEnv("DEMO_OWNER_ACCOUNT_ID");
const key = PrivateKey.fromStringECDSA(requireEnv("DEMO_OWNER_KEY"));
let cookie = "";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0] ?? "";
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
  return JSON.parse(text) as T;
}

async function signIn(): Promise<void> {
  const challenge = await call<AuthChallenge>("POST", "/api/auth/challenge", { accountId: owner, network: "testnet" });
  await call("POST", "/api/auth/verify", { challengeId: challenge.challengeId, accountId: owner, signatureMap: signMessageLikeWallet(challenge.message, key), acceptedPublicTrail: true });
  console.log(`signed in as ${owner}`);
}

function summarize(body: DecisionsResponse): void {
  for (const d of body.decisions) {
    const f = body.findings.find((x) => x.id === d.findingId);
    console.log(`${d.id}  ${f?.kind}  ${d.state}  candidate=${d.candidateId ?? "-"}  refusal=${d.refusal?.code ?? "-"}  scoutSeq=${d.scout?.hcsSequence ?? "-"} checkerSeq=${d.checker?.hcsSequence ?? "-"}`);
    console.log(`    ${d.reason}`);
  }
}

async function approve(decisionId: string): Promise<void> {
  for (let guard = 0; guard < 5; guard++) {
    const built = await call<BuiltStep>("POST", `/api/decisions/${decisionId}/steps/next`);
    const list = await call<DecisionsResponse>("GET", "/api/decisions");
    const decision = list.decisions.find((d) => d.id === decisionId);
    const finding = list.findings.find((f) => f.id === decision?.findingId);
    const candidate = finding?.candidates.find((c) => c.id === decision?.candidateId);
    if (!finding || !candidate) throw new Error("Card not found");
    const expectation = planFor(finding, candidate)[built.step.ordinal];
    if (!expectation) throw new Error("Step outside the card's plan");
    const router = finding.network === "testnet" ? "0.0.19264" : "0.0.3045981";
    const ctx: VerifyContext = { decisionId, owner, ownerEvm: `0x${key.publicKey.toEvmAddress()}`, allowedSpenders: [router], allowedContracts: [router] };
    const bytes = Buffer.from(built.transactionBytes, "base64");
    const check = verifyTransactionBytes(bytes, expectation, ctx);
    if (!check.ok) throw new Error(`Refusing to sign: ${check.problems.join("; ")}`);
    console.log(`step ${built.step.ordinal + 1} of ${built.stepCount}: ${built.step.kind} verified against the card, signing`);
    const result = await call<StepResult>("POST", `/api/steps/${built.step.id}/signature`, { signatureMap: signTransactionLikeWallet(bytes, key) });
    console.log(`  -> ${result.step.state} tx ${result.step.txId} fee ${result.step.feeChargedTinybar ?? "-"} received ${JSON.stringify(result.step.received)}`);
    if (!result.next) {
      console.log(`decision ${result.decision.state}`);
      return;
    }
  }
}

async function main(): Promise<void> {
  const [command, a, b] = process.argv.slice(2);
  await signIn();
  if (command === "scan") summarize(await call<ScanResponse>("POST", "/api/scans"));
  else if (command === "list") summarize(await call<DecisionsResponse>("GET", "/api/decisions"));
  else if (command === "choose" && a && b) summarize(await call<DecisionsResponse>("POST", `/api/decisions/${a}/choice`, { candidateId: b }));
  else if (command === "approve" && a) await approve(a);
  else if (command === "limits" && process.argv.length >= 8) {
    const [perAction, perDay, keep, impact, slip] = process.argv.slice(3);
    const hbar = (v: string | undefined): string => (BigInt(v ?? "0") * 100_000_000n).toString();
    const limits: OwnerLimits = { perActionTinybar: hbar(perAction), perDayTinybar: hbar(perDay), reserveFloorTinybar: hbar(keep), maxImpactBps: Number(impact), slippageBps: Number(slip) };
    const challenge = await call<LimitsChallenge>("POST", "/api/limits/challenge", limits);
    const saved = await call<LimitsResponse>("PUT", "/api/limits", { challengeId: challenge.challengeId, limits, signatureMap: signMessageLikeWallet(challenge.message, key) });
    console.log(`limits saved ${saved.updatedAt}\n${saved.signedMessage}`);
  }
  else throw new Error("Usage: drive.ts scan | list | choose <decisionId> <candidateId> | approve <decisionId> | limits <perAction> <perDay> <keep> <moveBps> <shortfallBps>");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
