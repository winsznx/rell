# Rell

Rell checks your Hedera account, picks what's worth doing, and does it once you approve.

Pending airdrops and open approvals. One agent proposes, a second can veto,
code holds the limits, you sign, and every decision and refusal lands on the Hedera
Consensus Service. Rell never holds your key.

Live: https://rell.relaycore.xyz · Audit topic: 0.0.11744440 · Demo video: available in the ETHGlobal submission

[![CI](https://github.com/winsznx/rell/actions/workflows/ci.yml/badge.svg)](https://github.com/winsznx/rell/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
![Node 22](https://img.shields.io/badge/node-22-339933)
![Network: Hedera testnet](https://img.shields.io/badge/transactions-Hedera%20testnet-5b21b6)

Rell is an AI agent app for Hedera accounts. It reads an account from public data, finds pending HIP-904 airdrops, idle HBAR and open token approvals, and proposes one action per finding. You approve in your own wallet. Rell checks the signed transaction against an allowlist, submits it, reads the result back from the mirror node and writes the whole story to a public HCS topic that anyone can verify with one command.

Every transaction in this build runs on Hedera testnet. Mainnet is read only. You can check any mainnet account and see what Rell would find, but a mainnet finding never offers a button that signs.

## What it does

Rell looks at three kinds of findings.

| Finding | What Rell can do on testnet |
|---|---|
| Pending token airdrops (HIP-904) | Claim and sell on SaucerSwap V1 for HBAR, claim and keep a reviewed token, or leave it |
| Idle HBAR | Shown with its reason. Rell never offers an action that earns nothing, and no testnet node pays for more stake today |
| Live HBAR, token and NFT allowances | Keep, or revoke |

The loop:

1. You type an account ID. Rell shows what it found, read from public data, with no wallet.
2. You prove you own the account by signing a free message with a connected Hedera testnet wallet. The test signer script also supports reproducible testnet runs.
3. Scout, the first agent, picks one option per finding from a list code has already checked. Checker, the second agent, forms its own view without seeing Scout's choice and can veto.
4. Rell shows each proposal with the numbers, the reason, the fees and the limits it passed. It shows refusals too.
5. You approve and sign. Rell builds the transaction with you as payer, checks it against the allowlist, takes your signature, checks the signed bytes and the guards again, and submits.
6. Rell reads the result from the mirror node and shows before and after.
7. Every proposal, refusal, veto, approval and result is written to an HCS topic.

Screenshots, added later:

| A refusal | An executed action |
|---|---|
| `docs/images/refusal.png` | `docs/images/executed.png` |

## Testnet proof

All rows are Hedera testnet transactions. Open any of them on HashScan. The account IDs are testnet accounts created for this project.

| What | Transaction (testnet) | Fee |
|---|---|---|
| Swap 1 HBAR for 55.53355 SAUCE on SaucerSwap V1 router `0.0.19264` | [`0.0.11743902@1796466759.714463830`](https://hashscan.io/testnet/transaction/0.0.11743902@1796466759.714463830) | 0.27049252 HBAR |
| Airdrop 100 SAUCE to the demo owner (HIP-904) | [`0.0.11743902@1796467900.841959077`](https://hashscan.io/testnet/transaction/0.0.11743902@1796467900.841959077) | 2.23263624 HBAR |
| Claim the airdrop | [`0.0.11744099@1796467916.405750828`](https://hashscan.io/testnet/transaction/0.0.11744099@1796467916.405750828) | 0.02210529 HBAR |
| Approve exactly 100 SAUCE to the router | [`0.0.11744099@1796467955.644647228`](https://hashscan.io/testnet/transaction/0.0.11744099@1796467955.644647228) | 1.10526547 HBAR |
| Swap 100 SAUCE for 1.79109248 HBAR, minimum 1.77318155, router allowance 0 afterwards | [`0.0.11744099@1796467965.843427169`](https://hashscan.io/testnet/transaction/0.0.11744099@1796467965.843427169) | 1.63692728 HBAR |
| Approve 1 HBAR allowance, then revoke it | [approve `0.0.11744099@1796468002.320793592`](https://hashscan.io/testnet/transaction/0.0.11744099@1796468002.320793592), [revoke `0.0.11744099@1796468011.512037072`](https://hashscan.io/testnet/transaction/0.0.11744099@1796468011.512037072) | |
| Create a lure test token `0.0.11744184` and airdrop it to the demo owner | [`0.0.11743902@1796468101.731922283`](https://hashscan.io/testnet/transaction/0.0.11743902@1796468101.731922283) | 22.10530968 HBAR |
| Revoke through Rell: owner chose to revoke a builder-seeded 5 HBAR router allowance | [`0.0.11744099@1796470157.000000000`](https://hashscan.io/testnet/transaction/0.0.11744099@1796470157.000000000) | 1.12065744 HBAR |
| Agent-decided claim and swap through the deployed app, step 1: claim 1,340 SAUCE | [`0.0.11744099@1796482977.000000000`](https://hashscan.io/testnet/transaction/0.0.11744099@1796482977.000000000) | 0.02260158 HBAR |
| Step 2: approve exactly 1,340 SAUCE to the router | [`0.0.11744099@1796482988.000000000`](https://hashscan.io/testnet/transaction/0.0.11744099@1796482988.000000000) | 1.13007969 HBAR |
| Step 3: swap on SaucerSwap V1, 24.04456553 HBAR received, router allowance 0 afterwards | [`0.0.11744099@1796482999.000000000`](https://hashscan.io/testnet/transaction/0.0.11744099@1796482999.000000000) | 1.67173248 HBAR |

The first seven rows are feasibility scripts in `scripts/feasibility/`, run by the builder before the app existed. They proved the claim, approve, swap and revoke paths work on testnet. The revoke row went through the full app path. The owner chose revoke, a test signer signed after verifying the transaction bytes, the server verified the signature and checked again, submitted, and read the result back. Its HCS records are sequences 5 (owner choice), 6 to 8 (approval records, written three times by a bug that is since fixed), 9 (submitted) and 10 (executed). `pnpm verify:audit` passes and reports the repeated approvals as harmless.

The last three rows are the qualifying DeFi action, decided by the agents on the deployed backend. Scout (`gpt-6-luna`) proposed claim and swap for a builder-seeded SAUCE airdrop (HCS sequence 17), and Checker, without seeing Scout's choice, picked the same option (sequence 18). The owner approved (19), and each step was signed by the test signer after it verified the bytes against the card, then re-checked and submitted by the server (20 to 25). The swap's minimum came from the card, and the fresh quote passed the slippage guard before sending.

Audit topic: [`0.0.11744440`](https://hashscan.io/testnet/topic/0.0.11744440). It has no admin key and its submit key is a 1-of-2 list of Scout and Checker. Sequences 1 and 2 are the agents' identity records.

| Agent | Testnet account | HCS-14 UAID |
|---|---|---|
| Scout | `0.0.11744100` | `uaid:aid:PfVFBZRPy3p5cfugp9UwxuBDrhQx7kKtx4kYATuAT65b4GwpfYWymEuJyo8HmoDey;uid=0;registry=self;proto=a2a;nativeId=hedera:testnet:0.0.11744100` |
| Checker | `0.0.11744101` | `uaid:aid:7Zcwan2Gh5opf8shi46FnzMN4Q9ZcwXsRHP19FsVTCmThiaHPL16dnyzoL2BovmkKm;uid=0;registry=self;proto=a2a;nativeId=hedera:testnet:0.0.11744101` |

The live HashPack revoke is [`0.0.11744099@1796570020.000000000`](https://hashscan.io/testnet/transaction/0.0.11744099-1796570020-000000000): the owner signed an allowance of zero HBAR to spender `0.0.11743902`; HashScan reports success. A veto record is not shown in the demo. See [Limits and known gaps](#limits-and-known-gaps).

## How the agent makes its decisions

Rell splits the work so that a model never touches an address, an amount or a transaction.

| Step | Done by | Output |
|---|---|---|
| Read account, tokens, pools, rates | code | typed facts with a source and a time |
| Spam, impersonation, price, pool and limit checks | code | hard refusals that no model can lift |
| Amounts, fees, minimum output, routes, reserve | code | numbers |
| Candidate options per finding | code | for example `leave`, `claim_keep`, `claim_swap` |
| Choose and explain | Scout (model) | one candidate per finding, with a reason |
| Independent judgement | Checker (model, separate account, separate prompt, a second model by default) | its own pick, or a veto |
| Final gate | code | proposal or refusal |
| Build, verify, submit | code | transaction |

The system prompts are in [docs/spec/prompts](docs/spec/prompts/README.md).

### Safety order

Each finding type has a fixed order of options, safest first.

| Finding | Order, safest first |
|---|---|
| Airdrop | `leave`, `claim_swap`, `claim_keep` |
| Idle HBAR | `no_change`, `native_stake` |
| Allowance | `revoke`, `keep` |
| Native staking | `no_change`, `native_stake` |

`claim_swap` ranks safer than `claim_keep` because it ends price exposure at once, for a higher fee.

### How Checker stays independent

Checker never sees Scout's choice or reason. It gets the same facts and the same candidate list, and it either names the candidate it would pick or vetoes. Code compares the two picks by safety rank. If Checker picked the same one, the verdict is agree. If Checker picked a safer one, the final choice moves there. If Checker picked a riskier one, code ignores it. A veto means no transaction for that finding, and it always wins.

Other rules that bind both models:

- A token that code refused never reaches a model. Not even its name.
- For other tokens, name, symbol and memo go in as quoted data, capped at 32 characters, with lookalike letters folded and `://` defanged.
- A model can only return a `candidateId` from the finding's list. Anything else is dropped and the finding is held.
- Low confidence on any option other than the safest turns the choice into the safest.
- Every number in a reason must appear in the facts the model was given. If one does not, code replaces the reason with its own template and the record notes the replacement.
- Only findings where code allowed two or more options go to a model. If code allows one option, code proposes it and no model pretends to choose.
- If a model is down, times out after 30 seconds, or returns invalid output twice, Rell proposes nothing for those findings and says so. It never falls back to a default action.

### Airdrop thresholds

Code applies these in order, and the first failure is the verdict. First come the lure, impersonation, deleted or paused token, missing sender balance, no SaucerSwap listing or V1 pool against HBAR, custom fee, and fees-exceed-value checks. A swap is then allowed only if all of this holds.

| Rule | Value |
|---|---|
| HBAR side of the pool, token reviewed by SaucerSwap | at least 10,000 HBAR |
| HBAR side of the pool, token not reviewed | at least 50,000 HBAR, and the card says "not reviewed by SaucerSwap" |
| Price impact, `amountIn / (reserveIn + amountIn)` | at most 1.5% (owner limit, default) |
| Expected HBAR | at least `max(20, 5 x estimated fees)` |
| Slippage tolerance, sets `amountOutMin` | 1.0% below the quote (owner limit, default) |
| Drift between approval and submission | refuse if the fresh quote is below `amountOutMin` |
| Second price (GeckoTerminal) | within 5% of the SaucerSwap quote. Missing means refuse for unreviewed tokens |
| Spending limits | per action and per rolling 24 hours (defaults 1,000 and 2,000 HBAR) |

`claim_keep` is allowed only for reviewed tokens whose value is above the claim fee, and the card says that holding is price exposure. An NFT defaults to `leave`.

### Idle HBAR

Reserve is the largest of the owner's floor (default 100 HBAR), 1.5 times the largest single outgoing HBAR payment in the last 30 days, and 20 HBAR. Idle is balance minus reserve minus HBAR already committed to open proposals. On testnet Rell offers native staking when the account is not staking, or stakes to a node that declines rewards or is no longer listed. It picks the listed node with the lowest stake to maximum-stake ratio that is below its maximum.

Today that returns nothing on testnet, because every testnet node is at its stake limit (450,000,000 HBAR each) and stake above the limit earns nothing. Rell proposes no change and says why. Stader has no testnet deployment, so Rell does not deposit into HBARX. The HBARX comparison is a labelled mainnet reading (30-day growth 5.93%, exchange rate 1.44889890 now against 1.44186425 thirty days earlier, against a native reward rate of about 1.81% on mainnet and 0.67% on testnet).

### Allowances

| Case | Options code allows |
|---|---|
| Spender is the WHBAR contract or a deprecated router | `revoke` |
| Unknown spender, something reachable | `revoke` |
| Unknown spender, nothing reachable | `revoke`, `keep` |
| Known spender, reachable value below twice the revoke fee | `keep`, with "not worth the fee today" |
| Known spender, not used in 30 days | `revoke`, `keep` |
| Known spender, used in the last 30 days | `keep`, `revoke` |

Reachable is the smaller of the remaining allowance and the owner's balance of that asset.

For the full walk-through, with the state machine and the HCS record schema, read [docs/architecture.md](docs/architecture.md).

## Guardrails and what the agent can never do

One function, `verifyTransaction` in `packages/verify`, decides whether a transaction may be signed or submitted. The server runs it on every transaction it builds and again on the signed bytes before submitting. Anything not on the allowlist is refused. The web app also checks the bytes before asking the wallet to sign. The wallet prompt is the last line of defence. The package has its own tests.

On the owner's account, Rell can never:

- Sign for the owner, or ask for the owner's key or recovery phrase.
- Create an allowance to any account other than the SaucerSwap V1 router, for the exact amount of a sale in the same plan.
- Create any HBAR allowance or any NFT approval.
- Transfer HBAR, tokens or NFTs to anyone. No transfer transaction type is on the allowlist.
- Call any contract or function other than the router's `swapExactTokensForETH`.
- Set a swap recipient other than the owner.
- Change the owner's keys, memo, auto-renew account, or anything on the account other than the staking target.
- Send any transaction type other than: token claim airdrop, token associate, allowance approve and delete, one router contract call, account update for staking.
- Use a transaction with a payer other than the owner, a memo other than `rell:<decisionId>`, or a validity window over 180 seconds.
- Go over the per-action or 24-hour limit.

Rell holds only the keys of Scout and Checker, which pay for HCS messages. Details, including what a compromised server could do, are in [docs/security.md](docs/security.md).

## Architecture

```mermaid
flowchart LR
  subgraph Owner
    BR[Browser]
    WL[Wallet]
  end
  subgraph Rell
    WEB[Web app]
    API[API and executor]
    SCAN[Scanner and watcher]
    POL[Rules and verifier]
    SC[Scout]
    CK[Checker]
    AUD[HCS writer]
    DB[(Postgres)]
  end
  subgraph Data
    MN[Mirror node]
    SSA[SaucerSwap REST API]
    LLM[Model API]
  end
  subgraph Hedera testnet
    RT[SaucerSwap V1 router]
    NAT[Native: airdrop claim, allowances, staking]
    HCS[HCS audit topic]
  end
  BR --> WEB --> API --> DB
  WEB <--> WL
  SCAN --> MN
  SCAN --> SSA
  API --> POL
  POL --> SC --> LLM
  POL --> CK --> LLM
  API --> RT
  API --> NAT
  POL --> AUD --> HCS
  API --> AUD
```

| Path | What it holds |
|---|---|
| `apps/web` | Next.js app: landing, account check, review and approve screens. Wallet connection is not wired yet |
| `apps/server` | Hono API, scanner, watcher, executor, one long-running Node process |
| `packages/core` | Types, rules for airdrops, idle HBAR and allowances, limits, lure and impersonation detection |
| `packages/verify` | The transaction allowlist verifier and step plans |
| `packages/hedera` | Mirror client, SaucerSwap reads, transaction builders, signatures, HCS, audit verifier |
| `packages/agents` | Scout, Checker, prompts, model client |
| `packages/db` | Drizzle schema and migrations |
| `scripts` | Feasibility scripts, ops scripts, `verify-audit.ts` |

Rell deploys no smart contract. Native Hedera services and SaucerSwap do the work.

## Setup

### Prerequisites

- Node 22 and pnpm 10
- Postgres 16 reachable through a `DATABASE_URL`
- A funded Hedera testnet account from the [developer portal](https://portal.hedera.com), for the builder account that creates the others
- A model API key for live proposals. Without one the server starts and holds every proposal that needs a model, which is the honest model-down state
- A Reown project ID for browser wallet connection

These setup commands come from the scripts in this repo. Everything except `pnpm verify:audit` below was read from the code and not re-run when this README was written, because they spend testnet HBAR and write to `.env`. Treat the setup steps as unverified until you run them.

### Run on testnet

```bash
git clone https://github.com/winsznx/rell && cd rell
pnpm install
```

1. Create a builder key and fund it. The script creates `.env` if it is missing, writes `OWNER_KEY` to it and prints the EVM address. Send testnet HBAR to that address from the portal. Then add the other variables from `.env.example` to `.env` and delete any empty duplicate line.

   ```bash
   pnpm --filter @rell/scripts exec tsx feasibility/keygen.ts OWNER
   ```

2. Create the demo owner, Scout and Checker accounts. The script writes their IDs and keys to `.env` as `DEMO_OWNER_*`, `SCOUT_*` and `CHECKER_*`. The demo owner is created with no automatic token associations on purpose, so airdrops stay pending.

   ```bash
   pnpm --filter @rell/scripts exec tsx feasibility/setup-accounts.ts
   ```

3. Create the audit topic and publish both agents' HCS-14 identities. Leave `HCS_TOPIC_ID` empty and the script creates a new topic and writes the ID to `.env`. To reuse the existing topic `0.0.11744440` you need the Scout or Checker key that holds its submit key.

   ```bash
   pnpm --filter @rell/scripts exec tsx ops/publish-identities.ts
   ```

4. Create the database tables.

   ```bash
   export DATABASE_URL=postgres://localhost:5432/rell
   pnpm --filter @rell/db migrate
   ```

5. Set `MODEL_API_KEY`, `SESSION_SECRET` and `NEXT_PUBLIC_REOWN_PROJECT_ID` in `.env`. Set `COOKIE_INSECURE=1` for plain http on localhost.

6. Start the server and the web app in two terminals.

   ```bash
   pnpm --filter @rell/server start
   pnpm --filter @rell/web dev
   ```

7. Open http://localhost:3000, enter the demo owner's account ID, and press Check. The check is read only and needs no wallet.

8. To walk a proposal through approval, use the test signer. It signs the way a wallet does and talks to the real API.

   ```bash
   pnpm --filter @rell/scripts exec tsx ops/drive.ts scan
   pnpm --filter @rell/scripts exec tsx ops/drive.ts choose <decisionId> <candidateId>
   pnpm --filter @rell/scripts exec tsx ops/drive.ts approve <decisionId>
   ```

To seed something for Rell to find, `scripts/feasibility/t2-airdrop.ts` sends a SAUCE airdrop from the builder account to the demo owner, `scripts/feasibility/seed-lure-token.ts` creates the lure test token and airdrops it, and `scripts/ops/seed-hbar-allowance.ts` seeds an HBAR allowance to the router. Seeded items are the builder's. Say so wherever you show them.

### Environment

`.env.example` lists every variable. The ones you must set for a local testnet run:

| Variable | Used for |
|---|---|
| `NETWORK` | `testnet`. The server accepts `mainnet` for reading only |
| `OWNER_ACCOUNT_ID`, `OWNER_KEY` | Builder account that funds the others |
| `DEMO_OWNER_*`, `SCOUT_*`, `CHECKER_*` | Written by `setup-accounts.ts`. Keys are ECDSA. `.env.example` does not list the `DEMO_OWNER_*` names yet |
| `HCS_TOPIC_ID` | Audit topic |
| `OPENAI_API_KEY`, `SCOUT_MODEL`, `CHECKER_MODEL` | Live proposals. Both default to `gpt-6-luna` |
| `MODEL_DAILY_CALL_LIMIT`, `MODEL_DAILY_COST_LIMIT_USD` | Daily ceiling on model calls and spend. Defaults 300 calls and USD 0.50. Past either, proposals are held |
| `DATABASE_URL`, `SESSION_SECRET` | Server state and sessions |
| `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_REOWN_PROJECT_ID`, `WEB_ORIGINS` | Web app and CORS |
| `KILL_SWITCH`, `WATCHER`, `BUILDER_ACCOUNTS` | Operations, see [docs/runbook.md](docs/runbook.md) |

Never commit `.env`. It is in `.gitignore`.

## Verify the audit trail

```bash
pnpm verify:audit --topic 0.0.11744440
```

It reads the topic from the public testnet mirror node. It needs no keys and no running server. On this topic it prints:

```
Topic 0.0.11744440 on Hedera testnet: 10 records, 1 executed transactions checked against the ledger
  note: sequence 7: repeated approval record for dec_520c957a7a654483a088 (harmless)
  note: sequence 8: repeated approval record for dec_520c957a7a654483a088 (harmless)
PASS
```

It checks that:

- every record is paid by the agent account it names,
- every approval, submission and result follows an earlier proposal,
- where a model chose, a Checker record exists and did not veto,
- each named transaction exists on the ledger with the memo `rell:<decisionId>`, the recorded result and a consistent payer,
- no executed minimum exceeds the per-action limit recorded for the account.

Exit code 0 means pass, 1 means a record failed, 2 means bad arguments or an error reading the mirror node.

## Contracts and IDs

Rell deploys no contract. These are the existing contracts and tokens it reads or calls.

| Name | Testnet | Mainnet (read only) |
|---|---|---|
| SaucerSwap V1 router, the only contract Rell calls and the only token spender | `0.0.19264` | `0.0.3045981` |
| WHBAR token, used in swap paths | `0.0.15058` | `0.0.1456986` |
| WHBAR contract, never touched, an allowance to it means revoke | `0.0.15057` | `0.0.1456985` |
| SAUCE | `0.0.1183558` | `0.0.731861` |
| HBARX token | none | `0.0.834116` |
| Stader staking, informational reading only | none | `0.0.1412503` |
| Mirror node | https://testnet.mirrornode.hedera.com | https://mainnet-public.mirrornode.hedera.com |
| SaucerSwap REST API | https://test-api.saucerswap.finance | https://api.saucerswap.finance |

Testnet accounts of this project:

| Role | Account |
|---|---|
| Builder sender and feasibility account | `0.0.11743902` |
| Demo owner (max automatic associations 0) | `0.0.11744099` |
| Scout | `0.0.11744100` |
| Checker | `0.0.11744101` |
| Audit topic | `0.0.11744440` |
| Earlier feasibility topic with one test record | `0.0.11744163` |
| Lure test token | `0.0.11744184` |

The Stader IDs on mainnet come from on-ledger evidence. They are not checked against an official Stader page.

## Limits and known gaps

Stated plainly so you can judge the build.

- Testnet only. Mainnet findings are read only. No HBARX deposit exists in this build because Stader has no active testnet deployment.
- Native staking proposes nothing on testnet today because every testnet node is at its stake limit.
- If the model is unavailable or returns invalid output, proposals that need it are held. The hold is recorded and shown, and nothing runs by default.
- The second price check uses GeckoTerminal on mainnet reads (measured: 0.93% gap for 1,000 SAUCE on 5 December). GeckoTerminal does not index testnet tokens, so on testnet only tokens SaucerSwap reviewed can be sold, and unreviewed ones are refused as `unknown_token`.
- HashPack has signed a live testnet HBAR allowance revoke through the web app. The agent-decided claim and swap sequence used the test signer (`scripts/ops/drive.ts`), so that sequence is not evidence of browser wallet signing for swaps.
- x402 is not part of this build. Rell does not pay for data. Settling on Hedera mainnet would break the rule that mainnet is read only, and no third party sells this data on testnet.
- Deployed: web on Vercel (https://rell.relaycore.xyz), backend and worker on a shared Linux host behind HTTPS. See [docs/runbook.md](docs/runbook.md).
- Rell's daily limit is enforced by Rell's code and your wallet prompt. The network does not enforce it.
- Rell cannot promise a token keeps its price between approval and execution. It can only refuse a fill below the shown minimum.
- It cannot protect against a flaw in SaucerSwap contracts, and it cannot recover money already taken.
- A token with an innocent name and a real pool seeded to look deep, followed by a withdrawal of liquidity, is not caught by name rules. The pool floor, immediate sale and minimum output cap the damage.
- Rell is new software and has not been audited.

Tests when last run: core 145, hedera 29, agents 8, server 3. All passed. Run them with `pnpm test`.

## Findings for Hedera builders

Things we hit while building, in case you hit them too.

1. `@hiero-ledger/sdk` 2.90.1: `Transaction.fromBytes` throws `Cannot read properties of undefined (reading 'encode')` on the first decode in a Node ESM process and succeeds on every later call. Rell retries once on exactly that error and nothing else (`decodeTransaction` in `packages/verify`).
2. `@hashgraph/hedera-wallet-connect` 2.1.3 pins `@hiero-ledger/sdk` 2.79.0, while the server uses 2.90.1. Two SDK copies in one process break `instanceof` checks. The verifier is one package with the SDK as a peer dependency, and it re-decodes bytes with its own copy before checking types.
3. HIP-820 message signing prefixes the message with `'\x19Hedera Signed Message:\n' + message.length + message` before signing.
4. The SaucerSwap testnet API `price` for SAUCE reads about 58.97 HBAR while the router quotes about 0.018. Rell values tokens with router quotes.
5. Testnet mirror-node fee medians include zero-fee transactions. Filter them out before using a median.
6. The default contract in the published Stader plugin, `0.0.1027588`, is paused.
7. The SaucerSwap V2 QuoterV2 rate-limits public endpoints, so Rell uses V1 router quotes.
8. Every testnet node is at its maximum stake (450,000,000 HBAR), so a new native stake there earns nothing. Testnet native reward rate is about 0.67% a year, mainnet about 1.81%.

## AI usage

Nearly all code was written by Claude Code under the builder's direction. Inside the product, Scout and Checker both run on OpenAI `gpt-6-luna` with strict structured output. The code was written with Claude Code on `claude-opus-5-5`. Details in [docs/ai-usage.md](docs/ai-usage.md).

## Documentation

| Doc | What it covers |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Components, data flow, state machine, HCS records |
| [docs/security.md](docs/security.md) | Keys, signing model, threats and answers |
| [docs/runbook.md](docs/runbook.md) | Kill switch, key rotation, new topic, database restore |
| [docs/ai-usage.md](docs/ai-usage.md) | AI use in the build and at runtime |
| [docs/submission.md](docs/submission.md) | Draft submission text |
| [docs/demo-script.md](docs/demo-script.md) | Draft video script |
| [docs/spec/prompts](docs/spec/prompts/README.md) | Agent system prompts and AI coding instructions |

## Contributing and security

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md). Rell never asks for your recovery phrase or private key, in the app, the server or any message.

## License

Apache-2.0. See [LICENSE](LICENSE).
