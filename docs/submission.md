# Submission draft

Draft text for the ETHGlobal Agentic Markets 2026 submission, Hedera "Smartest DeFi Agent" prize. Every number is either a fact from a testnet transaction or a measurement, or a visible placeholder in the form `[fill from /proof]` or `[fill after deploy]`. Fill each placeholder from the live data before submitting, and delete any sentence that turns out to be untrue. The submission can be edited and resubmitted until the deadline, Sunday 6 December 2026, 18:00 WAT.

## Name

Rell

## One line

Rell checks your Hedera account for airdrops worth claiming and approvals left open, decides what is worth doing, and does it once you approve.

## Description

Hedera accounts collect pending airdrops and old approvals. In a sample of 179 recently active mainnet accounts (4 to 5 December 2026, method in docs/spec/PRD.md section 4), 70 had pending airdrops and 66 had a live HBAR or token approval. Only 4 of 313 pending fungible items passed Rell's SaucerSwap V1 selling rules, and 303 of all 616 pending items carried a link or reward wording.

Rell reads an account and decides. One agent, Scout, proposes: claim and sell this airdrop on SaucerSwap, keep or revoke this approval, stake to this node. A second agent, Checker, forms its own view without seeing Scout's choice and can veto. Code enforces spending limits, pool depth, price impact, slippage and token safety, and refuses lures, lookalike tokens and unknown tokens. Refused tokens never reach a model. You approve and sign, and Rell checks the signed transaction against an allowlist before it submits. Rell never holds your key.

Every decision and refusal is written to a Hedera Consensus Service topic that anyone can verify with `pnpm verify:audit --topic 0.0.11744440`, with no keys. Both agents have HCS-14 identities on that topic.

Everything in this build runs on Hedera testnet. Mainnet is read only. You can check any mainnet account and see what Rell would find, and a mainnet finding never offers a button that signs.

What happened on testnet so far, as of 5 December 2026:

- A claim, an exact approval and a swap of 100 SAUCE for 1.79109248 HBAR on SaucerSwap V1, signed by the demo owner account, with the router allowance back at 0 afterwards. These ran through the builder's feasibility scripts and proved the path before the app existed.
- The qualifying DeFi action, decided by the agents on the deployed app: Scout (gpt-6-luna) proposed claim and swap for a builder-seeded 1,340 SAUCE airdrop (HCS sequence 17), Checker independently picked the same option (18), the owner approved, and the claim, exact approval and SaucerSwap V1 swap executed with 24.04456553 HBAR received and the router allowance back at 0 (sequences 19 to 25).
- A revoke of a builder-seeded 5 HBAR router allowance through the app, signed by a test signer after it verified the bytes (sequences 5 to 10).
- Refusals recorded on the topic: 2 (sequences 3 and 14, the lure test token). Vetoes recorded: none yet.
- Accounts other than the builder's: none yet.

What this build does not do yet: no HBARX deposit, because Stader has no testnet deployment, and native staking proposes nothing on testnet today because every testnet node is at its stake limit. Signatures so far came from a local test signer that signs exactly as a wallet does; HashPack signing `[fill after the HashPack run]`. x402 is not part of this build: Rell does not pay for data.

Limits: new and unaudited. Spending limits are enforced by Rell and by your wallet prompt, not by the network. The airdrops and the allowance shown in the demo were seeded by the builder.

## How it is made

TypeScript, pnpm monorepo, `@hiero-ledger/sdk`, the Hedera mirror node, SaucerSwap V1, Hedera native airdrops (HIP-904), allowances and staking, HCS, HCS-14, Hono, Next.js, Postgres. Scout and Checker both run OpenAI `gpt-6-luna` with strict structured output, behind a reply cache and a daily budget. No x402: Rell does not pay for data. No smart contract of its own. The code was written by Claude Code under the builder's direction. See [ai-usage.md](ai-usage.md).

## Links

| Item | Link |
|---|---|
| Repository | https://github.com/winsznx/rell |
| Live app | https://rell-seven.vercel.app |
| Demo video | `[fill after upload]` |
| Audit topic (testnet) | https://hashscan.io/testnet/topic/0.0.11744440 |
| Swap, 100 SAUCE to HBAR (testnet) | https://hashscan.io/testnet/transaction/0.0.11744099@1796467965.843427169 |
| Agent-decided swap through Rell (testnet) | https://hashscan.io/testnet/transaction/0.0.11744099@1796482999.000000000 |
| Revoke through Rell (testnet) | https://hashscan.io/testnet/transaction/0.0.11744099@1796470157.000000000 |
| Refusal record | Topic sequence 14 |
| Checker record | Topic sequence 18 |
| Scout identity (HCS-14) | Topic sequence 1 |
| Checker identity (HCS-14) | Topic sequence 2 |

## Prize requirements mapped to evidence

| Requirement | Evidence |
|---|---|
| An AI agent that decides on and executes at least one DeFi action on Hedera testnet or mainnet | Agent-decided claim and SaucerSwap V1 swap on testnet: Scout record 17, Checker record 18, executed records 21, 23, 25, swap `0.0.11744099@1796482999.000000000` |
| Public GitHub repo with a README covering setup, architecture and how the agent makes its decisions | https://github.com/winsznx/rell (README sections Setup, Architecture, How the agent makes its decisions) |
| Demo video of five minutes or less showing the agent making a decision and acting on it | `[fill after upload]` |
| Guardrails like spending limits or human approval | Owner signs every step; per-action and daily limits; slippage, price impact, pool depth, lure and unknown-token refusals; allowlist verifier in browser and server |
| Useful decision audit trail on HCS | Topic 0.0.11744440, verifiable with `pnpm verify:audit --topic 0.0.11744440` |
| Multiple agents coordinating or competing | Scout proposes, Checker decides without seeing Scout's choice and can veto or move safer |
| Reacts to live data | Live pool reserves and quotes, re-checked before each step; the five-minute watcher withdraws proposals that drift past 0.5% |
| On-chain agent identity (HCS-14) | Identity records at topic sequences 1 and 2 |

An HBARX liquid staking deposit is not part of this build. Do not claim one.

## Submission checklist

- [ ] Prize "Smartest DeFi Agent" selected
- [ ] Repository public, licence present, `.env.example` present, CI green
- [ ] README setup works from a clean clone
- [ ] No secrets, no releases, no video files in the repository
- [ ] `pnpm verify:audit --topic 0.0.11744440` passes
- [ ] Video between 2 and 4 minutes, at least 720p, with audio and no music
- [ ] Every placeholder above replaced or its sentence deleted
- [ ] Seeded items captioned in the video
- [ ] Live app up
