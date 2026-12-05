# Architecture

Rell is a pnpm monorepo that runs as two processes: a Next.js web app and one long-running Node server. The server holds the API, the scanner, the watcher and the executor. There is no smart contract of Rell's own. Native Hedera services and SaucerSwap V1 do the work, and a new unaudited contract would add risk without adding a capability.

This document describes the build as it is today. Every transaction runs on Hedera testnet and mainnet is read only.

## Components

```mermaid
flowchart LR
  subgraph Owner
    BR[Browser]
    WL[Wallet or test signer]
  end
  subgraph Rell
    WEB[apps/web]
    API[apps/server API]
    SCAN[Scanner: check.ts]
    WATCH[Watcher: every 5 minutes]
    RULES[packages/core rules]
    VER[packages/verify allowlist]
    AG[packages/agents Scout and Checker]
    EX[Executor: builds, verifies, submits]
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
    NAT[Claim, allowances, staking]
    HCS[HCS audit topic]
  end
  BR --> WEB --> API --> DB
  WEB <--> WL
  SCAN --> MN
  SCAN --> SSA
  API --> SCAN --> RULES
  RULES --> AG --> LLM
  API --> EX --> VER
  EX --> RT
  EX --> NAT
  EX --> AUD
  AG --> AUD
  AUD --> HCS
  WATCH --> SCAN
  WATCH --> EX
```

| Package | Responsibility |
|---|---|
| `apps/web` | Landing page, account check, review and approve screens. Wallet connection is not wired yet |
| `apps/server` | `check.ts` reads an account. `decisions.ts` runs Scout and Checker and stores proposals. `executor.ts` builds, verifies, takes the signature and submits. `watcher.ts` rescans every five minutes. `audit.ts` writes HCS records. `telegram.ts` sends notices. `public-routes.ts` serves audit, status, proof and agents |
| `packages/core` | Types, the airdrop, idle HBAR, allowance and staking rules, limits, fees, lure and impersonation detection, refusal text, the check that a model's reason only uses known numbers, and the API contract shared with the web app |
| `packages/verify` | `verifyTransaction`, the allowlist, and `planFor`, which turns a chosen candidate into the owner-signed steps it needs |
| `packages/hedera` | Mirror client, SaucerSwap reads and router quotes, transaction builders, signature helpers (HIP-820), HCS writer and reader, HCS-14 identities, `verifyAudit` |
| `packages/agents` | The two system prompts, the OpenAI model client with its reply cache and daily budget, the `decide` function that runs Scout then Checker |
| `packages/db` | Drizzle schema and the first migration |
| `scripts` | Feasibility scripts T1 to T7, ops scripts, `verify-audit.ts` |

## Data flow for one scan

1. `GET /api/check/:accountId` reads the account from the mirror node. Pending airdrops, allowances, balances, staking nodes and fee medians come from the mirror node. Token listings, pools and reviewed status come from the SaucerSwap REST API. Quotes come from the V1 router `getAmountsOut` through the mirror node. Each value carries its source, the network and the read time. A source that fails is marked as failed. It is never filled in.
2. `packages/core` evaluates every finding and produces a verdict, a list of candidates or a refusal, and fixed refusal text. This is pure code with no model.
3. For an owner with a session, `POST /api/scans` sends findings with two or more candidates to the agents. Findings with one candidate are proposed by code. Refused findings are never sent.
4. Scout runs, then Checker. Code applies both outputs (see below) and stores each decision.
5. Records for the proposal, refusal, veto or hold go to the HCS topic.
6. The owner chooses a candidate, which may differ from the agent's. A different choice is recorded as an owner choice.
7. Approve builds step one of the plan, with the owner as payer, memo `rell:<decisionId>` and a 180 second validity. The built bytes pass `verifyTransaction` before they leave the server.
8. The signature comes back. The server attaches it, runs `verifyTransaction` again on the signed bytes, checks the guards again (sender still holds the tokens, the fresh quote is not below `amountOutMin`, limits) and submits.
9. The server reads the result from the mirror node by transaction ID and writes `executed` or `failed`. If the mirror node has no record yet, the step is `unknown` and the watcher reconciles it by transaction ID. Rell never sends a step twice.

Plans with several steps, such as claim, exact approve and swap, repeat steps 7 to 9 once per step. Each step needs its own signature.

## How Scout and Checker are combined

`decide` in `packages/agents/src/decide.ts` runs both agents against the same input JSON.

```mermaid
flowchart TD
  F[Finding with candidates from code] --> R{Refused or no candidates?}
  R -- yes --> REF[State: refused. No model sees it]
  R -- no --> ONE{Exactly one candidate?}
  ONE -- yes --> CODE[Code proposes it]
  ONE -- no --> S[Scout picks a candidate and a reason]
  S -->|model down or invalid| HELD[State: held]
  S --> C[Checker, without Scout's choice, picks a candidate or vetoes]
  C -->|model down or invalid| HELD
  C --> V{Veto?}
  V -- yes --> VETO[State: vetoed. No transaction]
  V -- no --> RANK{Compare safety ranks}
  RANK -->|same| AG[Proposed: Scout's pick]
  RANK -->|Checker safer| SAFER[Proposed: Checker's pick]
  RANK -->|Checker riskier| IGN[Proposed: Scout's pick, Checker's pick ignored]
```

What code does around the models:

- Scout's `candidateId` must be in the finding's list, or the finding is held with `invalid_output`.
- Scout's `low` confidence on anything but the safest candidate becomes the safest candidate.
- Checker's output is `{ findingId, candidateId, veto, reason }`. Code builds the verdict from it. Same rank is `agree`, lower rank is `safer`, higher rank is ignored.
- Each reason is checked against the facts the model was given. If it contains a number that is not in the facts, the reason is replaced by the template code wrote for that finding, and the record marks the replacement.
- One retry per model call, 30 second timeout. A second failure means `held`.

`modelInputFor` builds the model input: finding ID, kind, token text for tokens that were not refused (name, symbol and memo folded, defanged and capped at 32 characters), facts as label, value and unit, a code note, and the candidates sorted safest first with parameters and fees. Candidate IDs equal their action codes, for example `claim_swap`.

When no model key is configured the server uses `UnavailableDecisionModel`, which returns nothing. Every finding that needed a model is held and the status page says why.

## Decision states

```mermaid
stateDiagram-v2
  [*] --> found
  found --> refused: hard rule
  found --> weighing: candidates exist
  weighing --> vetoed: Checker veto
  weighing --> proposed: agreed or safer
  weighing --> held: model unavailable or invalid
  proposed --> withdrawn: numbers drifted or older than 10 minutes
  proposed --> declined: owner says not now
  proposed --> building: approve
  building --> refused: guard fails
  building --> awaiting_signature
  awaiting_signature --> declined: wallet rejects
  awaiting_signature --> expired: 180 seconds
  awaiting_signature --> rechecking: signed
  rechecking --> refused: guard fails
  rechecking --> submitted
  submitted --> unknown: no record yet
  unknown --> succeeded
  unknown --> expired: validity passed and not found
  submitted --> succeeded
  submitted --> failed
  succeeded --> building: next step
  succeeded --> done: last step
  failed --> partial: earlier steps succeeded
```

A proposal is valid for 10 minutes. Within that time an unchanged finding refreshes the same proposal instead of creating a new one. A proposal is withdrawn, with a record, when the minimum output drifts by more than 0.5 percent.

## Limits

Spending limits are per action and per rolling 24 hours. Only value leaving the account counts. A token sale counts at its quoted HBAR value, and fees, claims, revokes and staking updates count as zero. Defaults are 1,000 HBAR per action, 2,000 HBAR per day, a reserve floor of 100 HBAR, a 1.5% price impact cap and a 1.0% slippage tolerance. The owner can change them, within bounds the server enforces, by signing a message that lists the exact new values. That signed message is stored and an HCS `limits` record is written.

## HCS audit trail

Records are short JSON, at most 1,024 bytes, written by Scout's or Checker's account. The topic has no admin key, so it cannot be changed or deleted, and its submit key is a 1-of-2 list of the two agents.

| Field | Meaning |
|---|---|
| `v`, `t`, `net` | Schema version, record type, network |
| `d` | Decision ID. The transaction memo is `rell:<d>` |
| `agent` | HCS-14 UAID of the writing agent |
| `acct` | Salted hash of the owner account, not the account ID |
| `kind`, `action`, `asset`, `amt`, `min` | Finding kind, chosen action, asset, amount, minimum output |
| `rules`, `code`, `why` | Rules passed, refusal code, short reason |
| `model`, `owner` | Which model chose, or that the owner picked a different option |
| `tx` | Transaction ID, for `submitted`, `executed` and `failed` |
| `at` | Time written |

Record types: `identity`, `limits`, `proposed`, `refused`, `vetoed`, `withdrawn`, `approved`, `declined`, `submitted`, `executed`, `failed`, `expired`, `paid_data`.

`verifyAudit` in `packages/hedera/src/audit-verify.ts` checks the topic from the mirror node alone. See the README for what it covers. The first records on the topic are the identity records, sequence 1 for Scout and 2 for Checker, each carrying an HCS-14 UAID computed from the agent's registry, name, protocol and native account ID.

## Why it is built this way

- Code decides, models explain. The model's job is a choice among candidates code already allowed. That keeps a bad model output from becoming a bad transaction.
- Checker is blind to Scout. If Checker saw Scout's pick, it would tend to agree. Making it choose on its own and deriving the verdict in code gives a real second opinion.
- One verifier, shared. The browser and the server import the same allowlist, so they cannot drift apart. The SDK is a peer dependency of that package because two SDK copies in one process break `instanceof` checks.
- No fallback to a default action. If a model fails, Rell holds the finding and says so.
- Mirror node as the source of truth. Results, fees and the audit check all come from the public mirror node, not from the server's memory.

## Known deviations from the original design

- The second price check compares the router quote with GeckoTerminal's token price (converted with the network HBAR rate) and refuses beyond 5%. GeckoTerminal indexes SaucerSwap pools, so it is a sanity check, not an independent market. Testnet tokens are not indexed, so on testnet the input is null and only tokens SaucerSwap reviewed can be sold.
- Wallet connection and the browser-side byte check are not wired in `apps/web`.
- There is no HBARX deposit on testnet. The HBARX comparison code reads mainnet and is informational.
- x402 paid data is not part of this build.
