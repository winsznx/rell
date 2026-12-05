# Submission draft

Draft text for the ETHGlobal Agentic Markets 2026 submission, Hedera "Smartest DeFi Agent" prize. Every number is either a fact from a testnet transaction or a measurement, or a visible placeholder in the form `[fill from /proof]` or `[fill after deploy]`. Fill each placeholder from the live data before submitting, and delete any sentence that turns out to be untrue. The submission can be edited and resubmitted until the deadline, Sunday 6 December 2026, 18:00 WAT.

## Name

Rell

## One line

Rell checks your Hedera account for airdrops worth claiming and approvals left open, decides what is worth doing, and does it once you approve.

## Description

Hedera accounts collect pending airdrops, idle HBAR and old approvals. In a sample of `[fill from /proof: sample size]` recently active mainnet accounts, `[fill from /proof]` had pending airdrops, `[fill from /proof]` had a live HBAR or token approval and `[fill from /proof]` of the accounts holding 100 HBAR or more were not staking. Only `[fill from /proof]` of `[fill from /proof]` pending fungible items passed Rell's SaucerSwap V1 selling rules, and `[fill from /proof]` of all pending items carried a link or reward wording.

Rell reads an account and decides. One agent, Scout, proposes: claim and sell this airdrop on SaucerSwap, keep or revoke this approval, stake to this node. A second agent, Checker, forms its own view without seeing Scout's choice and can veto. Code enforces spending limits, pool depth, price impact, slippage and token safety, and refuses lures, lookalike tokens and unknown tokens. Refused tokens never reach a model. You approve and sign, and Rell checks the signed transaction against an allowlist before it submits. Rell never holds your key.

Every decision and refusal is written to a Hedera Consensus Service topic that anyone can verify with `pnpm verify:audit --topic 0.0.11744440`, with no keys. Both agents have HCS-14 identities on that topic.

Everything in this build runs on Hedera testnet. Mainnet is read only. You can check any mainnet account and see what Rell would find, and a mainnet finding never offers a button that signs.

What happened on testnet so far, as of `[fill after deploy: date]`:

- A claim, an exact approval and a swap of 100 SAUCE for 1.79109248 HBAR on SaucerSwap V1, signed by the demo owner account, with the router allowance back at 0 afterwards. These ran through the builder's feasibility scripts and proved the path before the app existed.
- Actions executed through Rell itself: 1, a revoke of a builder-seeded 5 HBAR router allowance, signed by a test signer after it verified the bytes, with HCS records at sequences 5 to 10.
- Refusals recorded on the topic: `[fill from /proof]`. Vetoes recorded: `[fill from /proof]`.
- Accounts other than the builder's: `[fill from /proof]`.

What this build does not do yet: no HBARX deposit, because Stader has no testnet deployment, and native staking proposes nothing on testnet today because every testnet node is at its stake limit. No model API key is configured yet, so live model proposals `[fill after deploy: update once a key is set]`. HashPack signing has not been run. x402 paid data is not part of this build.

Limits: new and unaudited. Spending limits are enforced by Rell and by your wallet prompt, not by the network. The airdrops and the allowance shown in the demo were seeded by the builder.

## How it is made

TypeScript, pnpm monorepo, `@hiero-ledger/sdk`, the Hedera mirror node, SaucerSwap V1, Hedera native airdrops (HIP-904), allowances and staking, HCS, HCS-14, Hono, Next.js, Postgres. Scout and Checker both run OpenAI `gpt-6-luna` with strict structured output, behind a reply cache and a daily budget. No x402: Rell does not pay for data. No smart contract of its own. The code was written by Claude Code under the builder's direction. See [ai-usage.md](ai-usage.md).

## Links

| Item | Link |
|---|---|
| Repository | https://github.com/winsznx/rell |
| Live app | `[fill after deploy]` |
| Demo video | `[fill after upload]` |
| Audit topic (testnet) | https://hashscan.io/testnet/topic/0.0.11744440 |
| Swap, 100 SAUCE to HBAR (testnet) | https://hashscan.io/testnet/transaction/0.0.11744099@1796467965.843427169 |
| First action through Rell, revoke (testnet) | https://hashscan.io/testnet/transaction/0.0.11744099@1796470157.000000000 |
| Refusal record | `[fill from /proof: topic sequence]` |
| Checker record | `[fill from /proof: topic sequence]` |
| Scout identity (HCS-14) | Topic sequence 1 |
| Checker identity (HCS-14) | Topic sequence 2 |

## Prize requirements mapped to evidence

`[fill from the official prize text: copy each requirement here and link its evidence before submitting]`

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
