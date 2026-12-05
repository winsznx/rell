> Product spec used to build Rell, published as written except that times are converted to UTC and two private planning items are removed: the kill criterion and the mainnet budget. Section 2.0 records decisions made during the build and overrides anything below it.

# Rell: Product Requirements Document

**Version:** 1.0
**Date:** Saturday 5 December 2026. Research cut-off 01:00 UTC.
**Status:** Build spec.
**Built for:** ETHGlobal Agentic Markets 2026, https://ethglobal.com/events/agenticmarkets . Target prize: Hedera "Smartest DeFi Agent" only.
**Dates (read from the event page on 2 December):** hacking began Thursday 3 December 17:00 UTC. Submissions due **Sunday 6 December 17:00 UTC**. Async judging from 20:00 UTC the same day. **[to verify]** on the event Info page (section 24.1).
**Mode:** From scratch. All project code is written after the start.
**Repo:** `<owner>/rell` on GitHub, public.

**Markers used in this document**

- **[to verify]**: a fact not yet proven by a primary source or a live run. Each one says how to check it. Section 30 collects them in order of how badly they can hurt.
- Every acceptance criterion in section 11 is required. Each names a test in section 21 or is a checklist item.
- All onchain amounts are integers in base units (tinybar for HBAR, 1 HBAR = 100,000,000 tinybar). Times are UTC.
- "Measured" means read from Hedera mainnet or a public API on 5 December between 00:20 and 00:50 UTC.

---

## Table of contents

1. Product in one page
2. Gates: dependencies and first feasibility test
3. Collision check and name check
4. Problem and evidence
5. Users
6. What Hedera gains
7. Closest products and entries
8. Standards the product is held to
9. Product copy and interface
10. User flows, screens and states
11. Features and acceptance criteria
12. How the agent decides
13. Spam and scam token safety
14. Signing model and custody
15. Architecture
16. Data model
17. APIs and integrations
18. Contracts, tokens, constants and fees
19. Security and trust boundaries
20. Edge and failure cases
21. Tests
22. Deployment and operations
23. Repo rules, README and what stays private
24. Event rules and prize requirements mapped to proof
25. Build plan, hour by hour
26. Demo video script
27. Submission text
28. Submission checklist
29. Risks and definition of done
30. Open items to verify, worst first
31. Sources

---

## 1. Product in one page

**Name:** Rell

**One line:** Rell checks your Hedera account for money sitting idle or exposed, decides what is worth doing, and does it once you approve.

**Who it is for:** a person with their own Hedera account in a wallet such as HashPack, holding some HBAR and some tokens, who does not read pool depth, allowance tables or fee schedules.

**What Rell looks at**

| Finding | What Rell can do |
|---|---|
| Pending token airdrops (HIP-904) | Claim and swap to HBAR on SaucerSwap, claim and keep, or leave |
| Idle HBAR | Keep a liquid reserve, deposit the rest into HBARX (Stader liquid staking), and stake the account natively |
| Live HBAR, token and NFT allowances | Keep, or revoke |

**The core loop (must work live on Hedera mainnet):**

1. The owner types an account ID. Rell shows what it found, read from public data, with no wallet needed.
2. The owner connects their wallet and signs a free message.
3. A first agent (**Scout**) chooses an action for each finding from options that code has already checked. A second agent (**Checker**) forms its own view and can veto.
4. Rell shows each proposal with numbers, the reason, the fees and the limits it passed. It shows refusals too.
5. The owner presses Approve and signs in their wallet. Rell checks the guards again and submits.
6. Rell reads the result from the mirror node and shows before and after.
7. Every proposal, refusal, veto, approval and result is written to a Hedera Consensus Service (HCS) topic.

**The qualifying DeFi action** is a real swap on SaucerSwap or a real liquid staking deposit. Claiming, revoking and choosing a staking node are useful, and Rell does not count any of them toward that requirement.

**What decides what:** code reads the chain, computes amounts, builds transactions and enforces every limit and refusal. Language models choose among the options code allows and explain why. A model never writes an address, an amount outside the offered set, or a transaction.

**What Rell never holds:** the owner's key. Rell asks for no allowance from the owner to any Rell account. Nothing of the owner's moves without a signature from the owner's wallet on that exact transaction.

**What Rell cannot do, stated plainly:** it cannot guarantee that a token keeps its price between approval and execution (it can only refuse to accept less than the shown minimum), it cannot protect against a flaw in SaucerSwap or Stader contracts, it cannot recover money already taken, and its limits are enforced by its own code and by the owner reading the wallet prompt. The network does not enforce Rell's daily limit.

---

## 2. Gates: dependencies and first feasibility test

### 2.0 Decisions and confirmed rules, 5 December 10:10 UTC (this subsection overrides anything below that conflicts)

**Network: Hedera testnet for every transaction. Mainnet is read only.** No mainnet HBAR is bought. Run the feasibility steps on testnet.

- The check page can read any real mainnet account and show findings. Proposals can be executed only for testnet accounts. Every screen shows the network, and a mainnet finding never offers a button that signs.
- The qualifying DeFi action is a SaucerSwap testnet swap signed by the owner. Testnet V1 router `0.0.19264`, WHBAR `0.0.15058`, SAUCE `0.0.1183558`. A read-only quote of 1 HBAR to SAUCE on the testnet mirror node returned about 55.5 SAUCE on 5 December.
- Stader has no active testnet deployment, so the HBARX deposit is not executed. Do not offer a deposit button and do not claim a deposit anywhere. For idle HBAR, execute native staking, and show the HBARX comparison only as a labelled mainnet reading.
- The hero stays. In 9.2 and 9.4 any line or card that promises an HBARX deposit changes to match: the Idle HBAR card body becomes "Keep what you spend. Stake the rest." with the button **Stake**.
- README, video and submission say "testnet" wherever a transaction is shown. Testnet HBAR comes from Hedera's developer portal **[to verify]** amount and limits.

**Confirmed by ETHGlobal in its Discord information channel, 5 December 10:08 UTC:**

| Rule | Detail |
|---|---|
| Deadline | Sunday 6 December, 12:00pm ET, which is 17:00 UTC |
| Editing | The submission can be edited and resubmitted any number of times before the deadline. Click Submit after each edit |
| Video | Mandatory. Between 2 and 4 minutes, at least 720p, with audio and without music. The upload fails otherwise |
| Team | Only staked and confirmed hackers can be on the team |
| Repository checks | A warning that repositories failed checks does not block submission. The team rechecks the code |

Submit a first complete version early and keep editing it.

Do these first. Nothing else is worth building until gate G3 passes.

### 2.1 Things that need someone else's approval, access or money

| # | Dependency | Who grants it | Deadline (UTC) | Fallback |
|---|---|---|---|---|
| D1 | Read the event Info page: dates, video rules, AI use and spec file rules, whether a submission can be edited after sending, partner prize selection | ETHGlobal (logged-in participant, in a browser) | Sat 5 Dec 07:30 | None. Follow the strictest reading in section 24.1 until read. |
| D2 | HBAR on mainnet | Exchange purchase and withdrawal | Sat 5 Dec 09:00 | Run the whole loop on Hedera testnet, which the prize accepts. Liquid staking then drops out (Stader has no active testnet deployment, section 18.4) and the qualifying action is the SaucerSwap testnet swap. Switch back to mainnet if funds land before Sat 22:00. |
| D3 | A Hedera-native wallet that signs through WalletConnect: HashPack first | HashPack | Probe Sat 13:00 to 15:00 | Kabila Wallet, then SaucerSwap Wallet **[to verify]** each. Last resort: `pnpm rell approve <stepId>`, a command the owner runs on their own machine that signs with their own key and sends only the signed bytes. It is real signing, and the README says which path the demo used. |
| D4 | WalletConnect (Reown) project ID | Reown dashboard, free signup | Sat 08:00 | Injected HashPack extension connection if it works without a relay **[to verify]**, otherwise the CLI signer. |
| D5 | Language model API key with tool or JSON schema output, for two agents | Model provider | Sat 07:00 | A second provider key. With no model, Rell shows findings and proposes nothing (section 12.7). |
| D6 | Swap quotes: SaucerSwap V1 router `getAmountsOut` through the public mirror node `/api/v1/contracts/call` | Public, no key. **Measured working.** | Re-check Sat 08:00 | `eth_call` on `https://mainnet.hashio.io/api` (measured working for the V1 router). Third: compute from pool reserves with `getReserves`. |
| D7 | Token list, prices and pools: `https://api.saucerswap.finance/tokens`, `/pools`, `/v2/pools` | Public. **Measured: HTTP 200 with no key.** SaucerSwap's docs say no key is needed. A community plugin README still says a key is required. | Re-check Sat 08:00 | Request a key from SaucerSwap. Meanwhile read V1 pools from the factory and reserves from contracts. |
| D8 | Liquid staking: Stader staking contract `0.0.1412503` | Public contract. **Measured: `paused()` false, 21 successful `stake()` calls in its last 100 results, a read-only stake simulation succeeds.** | Re-check before every deposit | Buy HBARX on SaucerSwap (route B in section 12.5). If both fail, the airdrop swap remains the DeFi action. |
| D9 | x402: a paid price read on Hedera mainnet through the Blocky402 facilitator, and a little USDC in the Scout account | Third-party price service and Blocky402. **Measured: facilitator `/supported` lists `hedera:mainnet`; the service returns HTTP 402 with a mainnet USDC price of 0.005.** No payment made yet. | First paid call by Sat 20:00 | CoinGecko's x402 price endpoint paid in USDC on Base (measured: returns 402 with a Base option at 0.005 USDC). If neither settles by Sun 08:00, ship without the x402 claim and say so. |
| D10 | Hosting with a long-running process, Postgres and HTTPS on a stable domain | Hosting provider | Sat 11:00 | A single small virtual server with Docker Compose. |
| D11 | Telegram bot token for approval notices | Telegram BotFather | Sat 17:00 | Browser notices only, stated in the README. |

### 2.2 Two traps found during research

1. **The published Stader defaults point at a paused contract.** The community Stader plugin for the Hedera Agent Kit lists mainnet staking contract `0.0.1027588`. Measured: its `paused()` returns true and `stake()` reverts with `Pausable: paused`. The contract that mints HBARX today is `0.0.1412503`, with undelegation contract `0.0.1412465`. Rell reads `paused()` and simulates the call before every deposit.
2. **The SaucerSwap V2 quoter is not usable on free public endpoints today.** Measured on mainnet: `QuoterV2` (`0.0.3949424`) returned HTTP 429 from both public mirror node hosts on every try, and the Hashio relay answered "contract ... is blacklisted". The V1 router quoted normally on all three. Rell quotes and swaps on **V1**. A paid mirror or RPC provider would be needed to add V2 routing **[to verify]**.

### 2.3 First feasibility test (G3)

**Question:** from code, can the owner's signature claim a pending airdrop, can a real SaucerSwap swap or liquid staking deposit execute with the owner's signature, and can a usable price be read first?

**Accounts.** `OWNER` (a new mainnet account, `max_automatic_token_associations = 0` while seeding so airdrops stay pending), `SENDER` (a second builder account that holds a little SAUCE), `SCOUT` and `CHECKER` (agent accounts). All keys in a local `.env` that is never committed. These are test accounts with small balances.

Run in this order, scripts in `scripts/feasibility/`.

| Step | Action | Pass condition |
|---|---|---|
| T1 | Quote: V1 router `getAmountsOut(1,000 SAUCE, [SAUCE, WHBAR])` and `getAmountsOut(500 HBAR, [WHBAR, HBARX])`; read `getExchangeRate()` and `paused()` on `0.0.1412503` | Numbers returned. (Measured today: 1,000 SAUCE quotes 160.0 HBAR; 100 HBAR quotes 69.04 HBARX against a mint rate giving 69.02.) |
| T2 | `SENDER` airdrops 1,000 SAUCE to `OWNER` with `TokenAirdropTransaction` | Appears in `/api/v1/accounts/{OWNER}/airdrops/pending` |
| T3 | `TokenClaimAirdropTransaction` signed by the `OWNER` key | `SUCCESS`; pending list empty; SAUCE balance rises by 1,000 |
| T4 | `AccountAllowanceApproveTransaction` of exactly 1,000 SAUCE to router `0.0.3045981`; simulate `swapExactTokensForETH` through the mirror node; execute with `amountOutMin` = quote less 1% | Swap `SUCCESS`; HBAR received at least `amountOutMin`; allowance reads 0 |
| T5 | Deposit 500 HBAR into HBARX by the route section 12.5 picks. Also run the other route with 5 HBAR | HBARX received at least the minimum shown; transaction fee recorded |
| T6 | Approve 1 HBAR allowance to the router, then revoke it by approving 0 | Allowance list shows it, then does not. Fee of each recorded |
| T7 | Create the HCS topic (submit key: Scout or Checker) and post one record | Readable from `/api/v1/topics/{id}/messages` |
| T8 | HashPack through WalletConnect: sign T3 and T4 shaped transactions with `hedera_signTransaction`, attach the signature on the server and submit | Both succeed. Record whether HashPack shows the claim and the swap readably. If `hedera_signTransaction` fails, test `hedera_signAndExecuteTransaction` |

Outcomes:

- T3 fails from code: stop and read the status code. Claiming is a documented native transaction, so a failure points to the account setup. If it cannot be fixed by 14:00, airdrop swapping depends on tokens claimed in another wallet, and the product copy says so.
- T8 fails for the claim only: Rell links to the explorer for the claim, then swaps itself. T8 fails for everything: use D3 fallbacks.
- T4 passes and T5 fails: continue, and section 12.5 switches off the failing route.

### 2.4 Package version trap

Measured from the npm registry: `@hashgraph/hedera-wallet-connect` 2.1.3 pins peer `@hiero-ledger/sdk` **2.79.0**, while `@x402/hedera` 2.33.0 depends on `@hiero-ledger/sdk` **2.90.1** and `@hashgraph/hedera-agent-kit` 4.2.0 needs `^2.90.1`. Keep the web app and the worker as separate workspace packages with their own SDK versions and pass transactions between them as bytes. **[to verify]** in T8 that bytes frozen by 2.90.x are signed correctly through the wallet library on 2.79.0.

Never show a hard-coded fee in the product. Show the estimate Rell computes from live data and the charged fee after execution.

---

## 3. Collision check and name check

**Result: no product or event entry was found with the same user (a person with their own Hedera account), the same job (check that account for idle or exposed money) and the same end result (reasoned decisions that, once approved, execute including a swap or deposit). The claim goes no further than the searches below.** Wallets and explorers already perform several single steps by hand (section 7).

### 3.1 GitHub repository search (`gh api search/repositories`, 5 December about 00:25 UTC)

| Query | Total | Note |
|---|---|---|
| `hedera airdrop agent` | 0 | |
| `hedera allowance revoke` | 0 | |
| `hedera idle hbar agent` | 0 | |
| `hedera claim airdrop HIP-904` | 0 | |
| `HIP-904 claim pending airdrop` | 0 | |
| `hedera pending airdrop claimer` | 0 | |
| `hedera allowance manager revoke dapp` | 0 | |
| `hedera token spam airdrop filter` | 0 | |
| `hbar auto stake agent` | 0 | |
| `hedera telegram portfolio assistant agent` | 0 | |
| `hedera dashboard allowances airdrops stake` | 0 | |
| `hedera portfolio agent saucerswap` | 0 | |
| `hedera staking agent HBARX` | 1 | a Stader plugin for the Hedera Agent Kit |
| `hedera wallet guardian` | 1 | a mobile wallet with a guarded vault |
| `hedera treasury agent approve` | 0 | |
| `hedera revoke` | 2 | unrelated |
| `hedera wallet cleaner`, `hedera dust airdrop spam`, `rell hedera` | 0, 0, 0 | |
| `hedera airdrop claim`, `hedera wallet manager airdrop staking`, `hbar dust swap`, `hashgraph allowance revoke` | 0 each | |
| `hedera allowance` | 8 | old SDK examples and two agent entries |
| `hedera approvals` | 8 | approval gates for agents, a general wallet |
| `ETHGlobal Agentic Markets` | 69 | see 3.2 |
| `hedera ethglobal created:>=2026-12-02` | 38 | |
| `hedera agent created:>=2026-12-02` | 65 | |
| Code search `airdrops/pending saucerswap` | 2 | one testnet template (below) |
| Code search `TokenClaimAirdropTransaction swapExactTokensForETH` | 0 | |

### 3.2 Event entries

The event related searches gave 102 distinct repositories. READMEs were fetched for 97 and scanned for `airdrop`, `allowance`, `idle` and liquid staking words. The public field is crowded with trading agents, agent marketplaces, x402 services and guard layers. None checks a person's account for airdrops, idle HBAR and allowances. The nearest:

| Entry | What it does | Why it is a different job |
|---|---|---|
| https://github.com/swiftbotlabs/cosign | Treasury agent on testnet. Rebalances on SaucerSwap under a 2-of-2 key and a network-capped allowance, HCS trail | Manages one treasury's HBAR allocation. No airdrops, staking deposit or account clean-up |
| https://github.com/AssiaTahi/wardfi | Liquidation guardian for a lending position | Protects a loan |
| https://github.com/akbar9696/sentra | Price watching SaucerSwap trading agent on testnet | Trades one pair |
| https://github.com/Rainboy12/crowdefi-hedera-agent | Reads market signals, swaps or stakes SAUCE on testnet | Trading agent with its own funds |
| https://github.com/RomarioKavin1/callwise | Agent that trades on other agents' calls; refuses airdrop tools | Trading |
| https://github.com/PandiChang/agent-payguard | Policy gate for agent spending with HCS log | A guard layer for other agents |

Also seen outside the event window: https://github.com/Stella112/scaffold-hbar-consumer (a testnet template with HIP-904 delivery, swap-to-pay and capped agent allowances; payments job, different user outcome).

### 3.3 Web search

Queries run on 5 December: "Hedera AI agent claim pending airdrops revoke allowances stake idle HBAR approve execute"; "HashPack pending airdrops claim reject HIP-904 wallet feature revoke allowances 2026"; "HashScan connect wallet revoke allowance button claim pending airdrop"; "HashPack manage token allowances revoke NFT allowance"; "revoke.cash Hedera support HTS allowances"; "Hedera allowance revoke tool dapp"; "Hedera idle HBAR agent put to work liquid staking approve airdrop"; "SaucerSwap wallet pending airdrops claim and swap dust consolidator"; "ethglobal showcase Hedera pending airdrops claim agent"; "ETHGlobal project airdrop claim agent revoke approvals AI wallet cleaner". They surfaced documentation, single-step tools (section 7), an ElizaOS plugin with show and claim airdrop actions (https://github.com/kantorcodes/eliza-plugin-hedera), an MCP tool that lists pending airdrops (https://glama.ai/mcp/connectors/io.github.VoiceScapee/voicescape/tools/check_pending_airdrops) and an Ethereum showcase project that revokes approvals through a narrow delegation (https://ethglobal.com/showcase/revoke-delegate-usnjs).

**Not searched:** the ETHGlobal showcase by browsing (the site refused automated reads), X, Discord and Telegram. **[to verify]** search the showcase in a browser for `airdrop`, `allowance`, `HBARX`; repeat 3.1 on Saturday 17:00 and Sunday 11:00. If the same job appears, record it and sharpen section 7. Never remove a feature for it.

### 3.4 Name check

- **"Rell" is already the name of Chromia's smart contract language** (https://github.com/ChromiaProject/rell, https://docs.chromia.com/governance/getting-started/rell-language). It is a developer language in a different product category. A developer searching the name will find it first. No wallet, agent or Hedera product called Rell was found.
- npm: `rell`, `rell-agent` and `rellagent` are unregistered (HTTP 404).
- DNS: `rell.xyz` and `rell.ai` resolve. `rell.app`, `rell.finance`, `rell.money` and `userell.xyz` returned no A record. **[to verify]** at a registrar, and run a trademark search. A DNS check is neither.
- Decision: keep **Rell**, say "Rell for Hedera" in titles where search matters, and name the repo `rell`.

---

## 4. Problem and evidence

### 4.1 Account sample

Method: successful `CryptoTransfer` transactions were read newest first from `https://mainnet-public.mirrornode.hedera.com`, stepping back through time, covering 4 December 09:16 UTC to 5 December 00:32 UTC. Distinct fee paying accounts: **179**. For each: balance and staking fields, pending airdrops, HBAR, token and NFT allowances. No request errored.

**Limits of this sample:** it is made of recently active payers, so it leans toward bots, services and heavy users. 10 of the 179 hold more than 10 million HBAR and are likely exchanges or institutions. It is not a count of people. Do not extrapolate it to all of Hedera.

| Measure | Accounts out of 179 |
|---|---|
| At least one pending airdrop | **70 (39%)** |
| At least one live HBAR or fungible token allowance | **66 (37%)** (68 counting NFT "all serials" approvals) |
| A live allowance to one of three SaucerSwap routers | 57 (32%) |
| HBAR allowance | 17 |
| Fungible token allowance | 65 |
| NFT approval for all serials | 10 |
| Holding at least 100 HBAR | 111 |
| Of those, not staking at all | **84 of 111 (76%)** |
| Holding at least 1,000 HBAR and not staking | 67 of 86 |

An earlier read of 150 accounts gave 72 with a pending airdrop, 48 with a live allowance and 88 of 112 not staking. The two reads agree in direction and differ in the exact shares.

### 4.2 Most pending airdrops are worth nothing, and many are lures

The 179 accounts had **616 pending airdrop items**: 313 fungible (44 distinct tokens) and 303 NFT (84 distinct collections).

| Measure | Result |
|---|---|
| Fungible tokens with a SaucerSwap V1 pool against HBAR | **10 of 44 (23%)** |
| Fungible pending items in such a token | **57 of 313 (18%)** |
| Fungible tokens whose pool holds at least 10,000 HBAR | 6 of 44 |
| Fungible tokens marked "due diligence complete" by SaucerSwap | 2 of 44, both worth under 1 HBAR in these airdrops |
| Fungible items that pass Rell's pool, impact, value and lure rules (section 12.4, second price not checked) | **4 items, in 2 of 179 accounts**, quoted between 49.9 and 400.1 HBAR |
| Items whose token name, symbol or memo carries a link or "claim" or "reward" wording | **303 of 616 (49%)**; 205 of 313 fungible; 20 of 44 fungible tokens |

Method notes: value is the constant product output after the 0.3% fee from V1 reserves read at 00:38 UTC. V2 pools were not valued. NFTs were not valued, and Rell treats pending NFTs as "leave" unless the owner chooses to keep one. The lure count is a text heuristic after folding lookalike characters; it can misjudge a legitimate token that says "reward".

A real example from the sample, shown with the link disabled: a token named `Hederɑ Rewɑrd` with the memo `Clɑim incentive rewɑrds 100,000ℏ ɑt hxxps://hederɑnet᎐ɑpp`. The letters and the dot are lookalike Unicode characters. The FBI published a warning about this pattern on Hedera in June 2025 (PSA250603): unsolicited airdrops whose memo urges the holder to visit a site that asks for the recovery phrase.

**What this means for the product, said honestly:** for most accounts the right answer about pending airdrops is "leave them". Rell's value there is saying so with a reason and catching the rare one that is worth claiming. The larger and more frequent value is idle HBAR and allowance hygiene.

### 4.3 What it costs to act

Measured on recent successful mainnet transactions, HBAR at the network rate of USD 0.0426. Native transaction types are medians of the latest 100. Contract calls are individual recent examples (a range where several were read):

| Action | Fee in HBAR |
|---|---|
| Claim a pending airdrop | 0.019 |
| Approve or revoke an allowance (`CryptoApproveAllowance`) | **1.18** |
| Swap token to HBAR on SaucerSwap V1 | 1.74 to 1.99 |
| Swap HBAR to token on SaucerSwap V1 | 0.29 to 0.53 |
| Stader `stake()` | 1.40 |
| Stader `unStake()` | 0.28 |
| Associate a token | 1.07 |
| Change staking node (account update) | 0.0047 |
| HCS message | 0.0065 |

So turning an airdrop into HBAR costs about **3.1 HBAR** (claim, approve, swap). Most airdrops in the sample are worth less than that. A person has no easy way to see this before pressing the buttons.

### 4.4 Idle HBAR

- Native staking has no lock-up and no slashing, and the whole account balance stays spendable (https://docs.hedera.com/learn/core-concepts/staking/staking.md). Maximum reward rate read from the network: about **1.81%** a year.
- HBARX redemption rate, read from `getExchangeRate()` on `0.0.1412503` at past blocks: 1.4085 (180 days ago), 1.4282 (90 days), 1.4419 (30 days), **1.4489** HBAR per HBARX now. That is about **5.9%** annualized over 30 days and 5.8% over 180 days. This is past performance. The reason it exceeds native staking was not established **[to verify]**, Stader documentation or support. A third-party report says Stader raised its HBARX commission to 12% in August 2026 (https://outposts.io/project/stader-sd/article/stader-increases-hbarx-commission-to-12-cmtct042q000104lcxotuzuyf) **[to verify]**.
- On 500 HBAR the measured difference (about 4.1 points) is about 20 HBAR a year. Rell says exactly this size of number and no larger.

### 4.5 Which liquid staking works today

| Option | Finding | Rell uses it |
|---|---|---|
| Stader HBARX | Mints through `0.0.1412503`; not paused; used on 4 December. Older contract `0.0.1027588` is paused. SaucerSwap V1 HBARX/HBAR pool held about 24 million HBAR | Yes, by mint or by buying on SaucerSwap |
| SaucerSwap xSAUCE | Works (single-sided staking contract `0.0.1460199`, in use on 5 December; 5 day average 4.5%, 30 day 3.5%) but it stakes **SAUCE**. It is not liquid staking for HBAR, and using it for idle HBAR would swap the owner into a different asset | No for idle HBAR |
| Native staking | Not a token; keeps HBAR liquid | Yes, for the reserve and for anyone who declines HBARX |
| Other HBAR liquid staking tokens | None found by search | **[to verify]** DefiLlama liquid staking list for Hedera |

---

## 5. Users

| User | Situation | Today | With Rell |
|---|---|---|---|
| **Holder** (primary) | Has a few hundred to tens of thousands of HBAR in HashPack, some tokens, a list of pending airdrops, old dApp approvals | Ignores the airdrop list or claims blindly; HBAR sits unstaked; never looks at allowances | Sees a short list of what is worth doing, with reasons and fees, and approves it |
| **Cautious newcomer** | Received a "reward" token with a link | Cannot tell a lure from a gift | Sees "Leave this. It asks you to visit a lookalike site." |
| **Active trader** | Uses SaucerSwap often, has router approvals piling up | Never revokes | Sees which approvals are still used and which expose a balance |
| **Anyone checking an account** | Has an account ID | Reads an explorer | Gets findings in plain words without connecting anything |

**Who it is not for:** custodial exchange balances, multisig or threshold key accounts (Rell shows findings and does not build transactions for them), and MetaMask-only users who cannot sign native Hedera transactions **[to verify]** what MetaMask can sign through the relay; Rell does not support it in this build.

**A real user outside the build:** ask one person with their own Hedera account to run the read-only check and, if they choose, approve one action with their own funds. Send them nothing. Ask written permission before quoting them, and publish no account ID or name without it. If nobody does, the submission says so.

---

## 6. What Hedera gains

1. **HBAR put to work** through a Hedera liquid staking token and through native staking, with the liquid reserve explained.
2. **SaucerSwap volume that comes from a real job**, with exact allowances that do not linger.
3. **A defence against the airdrop lure pattern** the FBI described on Hedera, built into a flow people use for gains.
4. **Smaller attack surface**: stale allowances found and closed.
5. **A working pattern for agent decisions on HCS**: proposal, independent check, owner approval and result, verifiable by anyone from the mirror node.
6. **HIP-904 used as designed**: claim what is worth it, leave the rest.
7. **x402 on Hedera mainnet** used by an agent to buy data for its own decision, and **HCS-14** identities for two agents.
8. **Findings for builders**: the paused default contract in a published plugin, the V2 quoter limits on public endpoints, SDK version pins that conflict. Put them in the README.

---

## 7. Closest products and entries

"What it needs" means what the person must do or know before that tool helps.

| Product | What it does | What it needs before it works | What Rell removes | What a judge sees as better in 30 seconds |
|---|---|---|---|---|
| **HashScan** (explorer, closest on actions) | With a wallet connected: claims pending airdrops, lists and edits HBAR and token allowances, deletes NFT allowances, rejects held tokens, changes staking. Confirmed in its source: `WalletClient_Hiero.claimTokenAirdrops`, allowance dialogs (https://github.com/hiero-ledger/hiero-mirror-node-explorer) | The person must find each tab, judge each token's value, liquidity and safety, know the fees, and go elsewhere to swap or liquid stake | The judging, the arithmetic and the tab hopping | One list: "Claim and swap this one for about 400 HBAR. Leave these 11. This one is a lure." |
| **HashPack** (wallet) | Token Inbox to approve or deny airdrops (https://www.hashpack.app/post/hashpack-token-inbox-your-gateway-to-frictionless-airdrops), native staking (https://hashpackapp.zendesk.com/hc/en-us/articles/27011352463249), swaps, allowance transactions for dApps | Same judgement per item. No value or spam guidance is described in the Token Inbox article. **[to verify]** in the current app whether HashPack now shows prices, spam flags or an allowance manager | Deciding what is worth it | Each item carries a verdict and a number before any button |
| **Lazy Superheroes Revoke Allowances** | Lists and revokes HBAR, token and NFT allowances (https://docs.lazysuperheroes.com/overview/lazy-dapps-and-solutions/revoke-allowances) | Knowing which spender matters and whether revoking is worth the fee | Keep or revoke, with exposure in HBAR and last use | "Keep: you used it Tuesday and it can reach nothing you hold" next to "Revoke: unknown spender can take 2,000 HBAR" |
| **Hedera Agent Kit and plugins** (toolkit) | Tools for allowances, airdrop queries, staking fields, SaucerSwap and Stader; a return-bytes mode for human signing | A developer, a prompt that names each action and a correct contract ID | The prompt. The person asks nothing | No chat box needed to get a result |
| **ElizaOS Hedera plugin** | Shows and claims pending airdrops for the agent's connected account | Running an agent that holds the account key | Key stays in the wallet | Wallet prompt appears; no key typed anywhere |
| **Cosign** (event entry) | Treasury rebalancing with owner co-signature | A treasury re-keyed to 2-of-2 | Rell works with the account exactly as it is | Works on any wallet account in under a minute |

**Where others are ahead, stated honestly:** HashScan and HashPack already do the single actions and are trusted. HashPack is where users already are. HashScan can reject held spam tokens, which Rell does not do. Cosign has network-enforced limits through its key structure, which Rell's design does not have.

**What Rell must show to win the comparison:** the refusal with a specific reason, the fee-aware decision, the route choice between minting and buying HBARX with both numbers, and a result that matches what was promised.

---

## 8. Standards the product is held to

| # | Requirement (checkable) | Source |
|---|---|---|
| S1 | The prize's three qualifications are met and each has a link in the README | Official prize text |
| S2 | Safety limits are deterministic code outside the model, and the model cannot widen them | A winning Hedera agent entry was described as having deterministic safety limits so the agent can read but not write (https://hedera.com/blog/these-are-the-winners-of-the-hello-future-apex-hackathon/) |
| S3 | Agent steps are attested on HCS and verifiable by a third party with one command and no keys | Another winner in the same list attested each agent step on HCS |
| S4 | Per-action and per-day spending caps exist and are shown | The third winner in that category had per-agent spending caps |
| S5 | Works on mainnet with real protocols | The same list's first place AI entry was live on mainnet; the DeFi list included an entry that executes through SaucerSwap |
| S6 | Human approval uses bytes the owner signs; the agent holds no owner key | Hedera Agent Kit `RETURN_BYTES` mode (https://github.com/hashgraph/hedera-agent-kit-js/blob/main/docs/TRANSACTION_MODES.md) |
| S7 | Only the SaucerSwap V1 router and, for HBARX, the Stader contracts in 18.1 may ever be a spender or call target | SaucerSwap contract list (https://docs.saucerswap.finance/developers/contracts.md) |
| S8 | No code touches the WHBAR contract directly, and no allowance is ever granted to it | SaucerSwap security advisory (https://docs.saucerswap.finance/developers/whbar/overview.md) |
| S9 | Every swap has a minimum output and a deadline; allowances are exact and consumed | SaucerSwap swap docs warn about minimum output |
| S10 | Claim transactions carry at most 10 pending airdrop IDs with no duplicates | https://docs.hedera.com/native/tokens/claim.md |
| S11 | Fungible and HBAR allowances are removed by approving zero; NFT serial deletions at most 20 per transaction | https://docs.hedera.com/native/accounts/adjust-allowance.md |
| S12 | New code imports `@hiero-ledger/sdk`; balances come from the mirror node | npm registry (2.91.0 current); Hedera docs |
| S13 | Token text is untrusted: never rendered as a link, never given to a model as instruction | FBI PSA250603 (https://www.bleepingcomputer.com/news/security/fbi-warns-of-nft-airdrop-scams-targeting-hedera-hashgraph-wallets/) |
| S14 | Lookalike characters are folded before matching, following Unicode confusable detection | https://www.unicode.org/reports/tr39/ |
| S15 | WCAG 2.2 AA: keyboard reachable, labelled inputs, status announced, risk never shown by colour alone | https://www.w3.org/TR/WCAG22/ |
| S16 | Usable at 360 px width | Wallet users approve on phones |
| S17 | Repo baseline: CI, secret scanning, pinned action SHAs, read-only workflow token, security policy, licence | https://scorecard.dev |
| S18 | Past x402 winners on Hedera built payment flows with HCS records of spend; Rell logs every paid call with its settlement transaction | https://hedera.com/blog/x402-bounty-on-hedera-winners-announced/ |

Judging rationale for past winners was not published on the pages read. Do not claim to know why they won. For ETHGlobal itself, a monthly report names nine Hedera winners at ETHGlobal Mumbai (November 2026) without describing why (https://genfinity.io/2026/12/02/hedera-november-2026-intelligence-report/), one Mumbai entry shows the pattern of an agent buying data over x402 under a hard budget with each payment recorded (https://github.com/felix859/EthGlobalMumbai, placement not stated), and ETHGlobal's own pages refused automated reads. **[to verify]** open the Mumbai prize page and two winning showcase pages in a browser on Saturday and add anything checkable.

---

## 9. Product copy and interface

The interface is part of the product and is built to a finished, premium standard. Sections 9.1 to 9.11 are the words. Sections 9.12 to 9.16 are the design. Use both exactly.

**Voice.** Short sentences that sell the outcome. One idea per line. The owner's words: HBAR, airdrop, claim, swap, stake, approval, revoke. Numbers before adjectives. No exclamation marks, no slogans that fit any product, no explaining the technology above the fold. Every `{...}` is filled by code from the same data the code acts on.

**Copy limits (a screen that breaks one is not done).** Headline up to 8 words. Subhead up to 22 words. Card title up to 5 words. Card body up to 14 words. Button up to 4 words. Finding line up to 16 words, with detail behind **Why**.

### 9.1 Name and lines

- **Name:** Rell
- **Headline:** Wake your idle HBAR. Close what's left open.
- **One-liner:** Rell checks your Hedera account, picks what's worth doing, and does it once you approve.
- **Browser title:** Rell for Hedera. Wake idle HBAR, close open approvals.

### 9.2 Landing page

**Header:** Rell wordmark. Links: How it works, Proof, Audit trail, Limits. Right: **Open app**, then the primary button **Check my account**.

**Hero**
- Pill: `✳ Checked · Explained · Signed by you`
- H1: `Wake your idle HBAR. Close what's left open.`
- Sub: `Rell reads your account, picks what's worth doing, and acts only after you sign.`
- Account field, placeholder `0.0.1234567`, with **Check my account** inside the field's right edge.
- Secondary button: **See a refusal** (scrolls to the refusal section).
- Under the field: `Read only. Nothing to connect.`

**Partner strip:** left `Reads Hedera. Sells on SaucerSwap. Stakes with Stader.` right: Hedera, SaucerSwap, Stader marks, each with its name.

**How it runs** (stepper, section id `how`)
- Heading: `Find it. Judge it. Sign it.`
- Side line: `A list of tokens helps nobody. A decision with a price, a fee and a reason does.`

| Step | Title | One line | Big figure | Figure label |
|---|---|---|---|---|
| 01 | Check any account | Airdrops, idle HBAR and approvals in one read. | 0 | keys or sign-ins needed to look |
| 02 | Two agents decide | One proposes. A second can veto. | 2 | must agree before you're asked |
| 03 | You sign | The wallet shows the same contract and amounts. | 1 | wallet approval per step |
| 04 | Rell reads it back | Hedera's record decides whether it worked. | 100% | of decisions and refusals written to the audit topic |

The last figure is shown only while the audit verification on `/audit` passes. Otherwise show the live count of records written.

**Three cards**
- Heading: `Three things worth checking`

| Card | Title | Body | Inner panel | Inner footer |
|---|---|---|---|---|
| Idle HBAR | Put spare HBAR to work | Keep what you spend. Deposit the rest into HBARX. | Reserve and amount rows | `Past growth is not a promise` |
| Airdrops | Claim the few worth claiming | Sees the price, the fee and the lure before you touch it. | One Leave row and one Refused row | `Most get left alone` |
| Approvals | Shut doors you forgot | See who can still take your tokens, and revoke. | Spender, limit, **Revoke** | `One signature, up to 20 entries` |

**Refusal section** (section id `refusal`)
- Heading: `The best answer is often no.`
- Line: `We checked {sampleAccounts} active accounts. {withAirdrops} had airdrops waiting. {passing} items were worth selling.`
- Footnote, always visible: `Recently active accounts, {sampleDates}. Includes bots and services. Method on the Proof page.` Starting values: 179, 70, 4, 4 to 5 December 2026. Re-run before submission and replace.
- Beside it, one real refusal card with the lure token name shown defanged, and the refusal text from 9.6.

**FAQ**
| Question | Answer |
|---|---|
| Can Rell move my money? | No. Nothing moves without a transaction you sign in your wallet. |
| Why not claim every airdrop? | Claiming and selling costs about 3 HBAR. Most are worth less. |
| What is HBARX? | Stader's token for staked HBAR. Its price against HBAR has grown, with no promise it will. |
| Is it audited? | No. Rell is new. Start with small amounts. |

**Final block:** H2 `Nothing idle. Nothing left open by accident.` Line: `Check an account in seconds. Sign only what you agree with.` Button **Check my account**. Link `See what Rell can't do`. "In seconds" ships only if the measured p95 check time is under 10 seconds. Otherwise use `Check an account now.`

**Footer:** `Rell is new, unaudited software. Not affiliated with Hedera, SaucerSwap or Stader.` Links: Proof, Audit trail, Limits, Status, GitHub.

### 9.3 Check results

- **Heading:** `{accountId}`
- **Summary line:** `{n} worth doing. {m} to leave alone.`
- **Groups:** `Do` · `Leave` · `Refused`
- **Primary button:** **Connect to act**

### 9.4 Findings and buttons

Each finding is one row: mark, title, one line, value at right, verdict tag, **Why**.

| Finding | Title | Line | Value | Buttons |
|---|---|---|---|---|
| Swap airdrop | `{symbol} airdrop` | `Sells for about {hbar} HBAR. Fees about {fees}.` | `+{net} HBAR` | **Claim and swap** · **Leave it** |
| Keep airdrop | `{symbol} airdrop` | `Reviewed token. Claiming costs about {claimFee} HBAR.` | `{amount}` | **Claim** · **Leave it** |
| Low value | `{symbol} airdrop` | `Fees would eat it.` | `{hbar} HBAR` | **Why** |
| Idle HBAR | `Spare HBAR` | `{amount} isn't earning. {reserve} stays free.` | `about {lstRate}% a year` | **Deposit** · **Change amount** · **Not now** |
| Native staking | `Not staking` | `No lock. Your HBAR stays in your account.` | `about {nativeRate}% a year` | **Stake to node {node}** |
| Revoke | `{spender}` | `Can still take up to {limit} {symbol}.` | `{exposure} HBAR reachable` | **Revoke** · **Keep** |
| Keep approval | `{spender}` | `Used {days} days ago. Known router.` | `{limit} {symbol}` | **Why** |

**Why** opens the inspector with these labelled blocks: `Reason`, `Numbers` (every input with its source and read time), `Risk`, `Route`.

- Rate line: `HBARX grew about {lstRate}% a year over the last 30 days. Native staking pays about {nativeRate}%. Past growth is not a promise.`
- Route line: `{route} gets you more HBARX today: {best} against {other}.`
- Risk line: `HBARX depends on Stader's contracts. Leaving means selling at market, or unstaking and waiting about a day.`
- Spender names: `SaucerSwap router` · `Stader` · `Unknown contract {id}`

### 9.5 Reasons the agent gives

One or two sentences, 28 words at most, only about facts on the card.

- `Deep pool. Selling moves the price under 1%, and the sale far outweighs the fees.`
- `You sent up to {x} HBAR at once this month, so I keep one and a half times that.`
- `Used {days} days ago, and the spender is SaucerSwap's router.`
- `No SaucerSwap review, and the supply can be wiped. I'm not proposing this.`

### 9.6 Refusals (fixed text, written by code)

Every refusal card shows `Refused`, the line below, and `Nothing moved.`

| Code | Text |
|---|---|
| `lure` | `Looks like a trap. It pushes you to a site or a reward. Never type your recovery phrase.` |
| `impersonation` | `Fake {symbol}. This is token {id}. The real one is {realId}.` |
| `unknown_token` | `No market found, so no way to price it.` |
| `thin_pool` | `Pool too small: {poolHbar} HBAR. Rell needs {min}.` |
| `price_impact` | `Selling would move the price {impact}%. Your limit is {max}%.` |
| `slippage` | `Price moved. You'd get {now} HBAR, under your minimum of {min}.` |
| `price_disagreement` | `Two price sources differ by {diff}%.` |
| `fees_exceed_value` | `Costs about {fees} HBAR to get about {value}.` |
| `over_limit` | `{amount} HBAR is over your {limitName} limit of {limit}.` |
| `custom_fee_token` | `This token takes its own fee on transfer. Rell won't sell it.` |
| `paused` | `{protocol} has paused this action.` |
| `sender_gone` | `The sender no longer holds these tokens.` |
| `checker_veto` | `Second agent said no: {reason}` |
| `tx_mismatch` | `The signed transaction didn't match what you saw.` |
| `stale` | `Older than {minutes} minutes. Check again.` |
| `key_type` | `This account needs more than one signature. Rell can look, not act.` |

### 9.7 Approve sheet

- Title: `{actionTitle}`
- Two tinted cards side by side: **You give** `{x}` and **You get at least** `{min}`
- Rows: `Fee about {fee} HBAR` · `Contract {name} {id}` · `Within your limits`
- Steps: a stepper, `Step {k} of {n}: {stepName}`, current step in a dark row
- Primary: **Sign in wallet** · Secondary: **Cancel**
- Under the button: `Your wallet should show the same contract and amounts.`

### 9.8 Connect and prove

- `Connect your wallet` · **Connect**
- `Sign a free message to show this account is yours. It moves nothing.` · **Sign message**
- Rejected: `Declined. Nothing changed.`
- Wrong network: `Switch your wallet to Hedera {required}.`
- Unsupported: `This wallet can't sign what Rell needs. Use HashPack.`

### 9.9 Limits page

- Heading: `Your limits`
- Line: `Rell checks these before it asks and again before it sends.`
- Fields: `Most per action` 1,000 HBAR · `Most per day` 2,000 HBAR · `Always keep` 100 HBAR · `Max price move` 1.5% · `Max shortfall` 1.0% (range 0.3 to 3.0)
- Save: **Sign and save**
- Note: `Hedera doesn't enforce these. Your wallet prompt is the final check.`

### 9.10 Empty, loading, error and success states

| Where | State | Text |
|---|---|---|
| Check | loading | `Reading your account` |
| Check | nothing found | `All clear. No airdrops waiting, spare HBAR working, nothing risky open.` |
| Check | account not found | `No account {id} on {network}.` |
| Check | invalid input | `Use an account ID like 0.0.1234567.` |
| Check | data source down | `Can't reach Hedera's public data. Nothing changed.` |
| Proposals | thinking | `Weighing {n} findings` |
| Proposals | model down | `Couldn't reason just now, so nothing is proposed. Findings below still stand.` |
| Airdrops | none | `No airdrops waiting.` |
| Approvals | none | `No open approvals.` |
| Idle HBAR | below minimum | `{idle} HBAR spare. Too small to earn back the fee. Native staking is still free.` |
| Approve | waiting | `Waiting for your wallet` |
| Approve | declined | `Declined. Nothing sent.` |
| Approve | wallet timeout | `Your wallet didn't answer. That transaction expired.` |
| Execute | checking | `Checking price and limits again` |
| Execute | sending | `Sending to Hedera` |
| Execute | success, swap | `Done. {hbar} HBAR received.` |
| Execute | success, deposit | `Done. {hbarx} HBARX in your account.` |
| Execute | success, revoke | `Closed. {spender} can't take your {symbol}.` |
| Execute | success, stake | `Staking to node {node}. Rewards start after a full day.` |
| Execute | success, claim | `Claimed {amount} {symbol}.` |
| Execute | failed onchain | `Hedera rejected it: {plainReason}. Fee {fee} HBAR. Nothing else moved.` |
| Execute | outcome unknown | `Sent, not yet confirmed. Rell won't send it twice.` |
| Multi step | stopped midway | `Step {k} failed. You hold {holding}. Still open: {allowances}.` with **Retry sale** and **Remove approval** |
| Audit | empty | `No records yet.` |
| Telegram | linked | `We'll message you when something needs a signature.` |

Every success state carries **View on HashScan**.

### 9.11 README opening (verbatim)

```
# Rell

Rell checks your Hedera account, picks what's worth doing, and does it once you approve.

Pending airdrops, spare HBAR and open approvals. One agent proposes, a second can veto,
code holds the limits, you sign, and every decision and refusal lands on the Hedera
Consensus Service. Rell never holds your key.

Live: https://<domain> · Audit topic: <topic id> · Demo: <video link>
```

### 9.12 Design system

Light, white, exact and quiet, with large confident type and one colour that means "Rell acts".

| Token | Value | Use |
|---|---|---|
| `--canvas`, `--surface` | `#ffffff` | page and cards |
| `--surface-muted` | `#f4f5f7` | panels behind lists |
| `--surface-strong` | `#ebedf1` | pressed and selected neutral |
| `--border` / `--border-strong` | `#e7e9ee` / `#d4d8e0` | hairlines |
| `--ink` / `--ink-secondary` / `--ink-muted` | `#0b0b0c` / `#5b6270` / `#8a909c` | text. Muted is for metadata at 14px or larger only after a contrast check |
| `--brand` | `#101114` | primary buttons, active step |
| `--accent` / `--accent-strong` / `--accent-soft` | `#0b7a6b` / `#085c51` / `#e4f3f0` | Do, links, focus |
| `--danger` / `--danger-soft` | `#d93b3b` / `#fdecec` | Refused, revoke |
| `--warning` / `--warning-soft` | `#c98a14` / `#fcf3e1` | pending, with ink text |
| `--success` / `--success-soft` | `#17a673` / `#e6f7f0` | confirmed on chain only |
| `--art` | `linear-gradient(158deg,#d3efe9 0%,#a9dcd2 55%,#86c7bb 100%)` with a soft white radial at top left | hero stage and stepper art only |

- **Type:** Instrument Sans 400, 500, 600. IBM Plex Mono 400 and 500 for account IDs, token IDs, hashes and amounts in records only.
- **Scale:** hero 76px, line height 1.02, tracking -0.038em, weight 500, max 15 characters per line. H2 52px, 1.06, -0.032em, weight 500. H3 22px weight 600. Body 17px, 1.6. App body 15px. Metadata 13px.
- **Radius:** controls 10px, panels 16px, cards and art stages 24px. Buttons and the section pill are fully round.
- **Buttons:** 48px high, 26px side padding. Primary black on white. Secondary white with `--border-strong`.
- **Elevation:** cards `0 1px 2px rgba(11,11,12,.04), 0 6px 18px rgba(11,11,12,.05)`. Floating cards `0 8px 26px rgba(11,11,12,.12)`.
- **Layout:** 1200px container, 104px between sections.
- **Motif:** horizontal account lines. A line that ends in a red square is something closed. A line that continues in the accent is something put to work. A dashed grey line is left alone. The motif always shows real state.
- **Tags:** `Do`, `Leave`, `Refused`, `Done`, always with the word.
- **Marks:** Rell wordmark in Instrument Sans 600 with a two-line mark: one line ending in a square, one running through. Partner marks come from their official brand kits with names beside them [to verify usage terms].

### 9.13 Landing composition

| Order | Section | Composition |
|---|---|---|
| 1 | Header | 72px, hairline below, wordmark left, links centre, actions right |
| 2 | Hero | Centred: pill, H1, sub, account field, secondary button |
| 3 | Hero stage | Two panels, 0.78 and 1.22 wide, 520px high or more. Left, neutral gradient: two floating cards at the bottom (`Lure airdrop refused`, `Approval still open`). Right, `--art`: the account card, with a floating `Read back from Hedera` meter overlapping its lower left |
| 4 | Account card | Header: account ID and check date. Readout: large figure `{n}` with `things worth doing`. Two motif lines. Four round actions: Check, Decide, Sign, Verify. Three finding rows with tags. Bottom row: `Review the plan` with `Nothing moves until you sign` |
| 5 | Partner strip | Hairline above, line left, marks right |
| 6 | How it runs | Pill, heading left and side line right, then a grey panel: four numbered steps left with the active one in a black row, `--art` panel right with the big figure on frosted white |
| 7 | Three cards | Equal columns, middle card lifted, each with an inner product panel |
| 8 | Refusal | Large line left, one real refusal card right on `--danger-soft` |
| 9 | FAQ | Heading left, four disclosure rows right |
| 10 | Final block | Centred H2, line, button, text link |
| 11 | Footer | One line and links |

The account card shows a saved check of a real account, labelled `Saved check, {date}`. It reads from the same component and data shape as the live app. No invented balances.

### 9.14 App composition

- **Shell:** 224px quiet left rail (Findings, Holdings, Activity, Limits), account switcher at top, active item with a 2px bar. No dashboard of metric cards. The home screen is the findings queue.
- **Findings:** heading and summary line, then ruled rows grouped Do, Leave, Refused. Refused starts collapsed with its count. A 360px inspector opens on **Why**.
- **Approve:** a focused sheet with the two tinted cards, three rows, the stepper and one primary button.
- **Run:** a vertical record, one line per stage with time and result. No lone spinner longer than 2 seconds without a line saying what is happening.
- **Receipt:** one verdict strip (`Done`, `Failed`, `Stopped midway`), then before and after rows and **View on HashScan**. It reads like a record. No confetti.
- **Audit:** a table with sequence, time, kind, subject and a verification state per row.

### 9.15 Motion, responsive and accessibility

- Motion: 140ms for state, 220ms for panels, 360ms for the motif, easing `cubic-bezier(.2,.8,.2,1)`. When an approval is revoked its line shortens into the square. When HBAR is deposited its line runs through. Reduced motion swaps movement for colour and label changes. Rows never animate in on page load.
- At 1440 and 1280: full rail, inspector beside the list. At 768: rail becomes a drawer, inspector slides over. At 390: bottom bar (Findings, Holdings, Activity, More), hero panels stack with the account card first, H1 at 44px, approve sheet is full screen with a sticky button. No horizontal scroll at any width.
- WCAG AA contrast, 44px touch targets, visible focus ring in the accent, full keyboard approval flow, run stages announced to screen readers, state never carried by colour alone.

### 9.16 Frontend bans and done check

**Banned:** purple or blue SaaS gradients, glows and orbs, glass panels beyond the one frosted figure, dark neon crypto styling, coin or rocket imagery, stock photos, locks and shields, chat as the interface, a metrics dashboard as home, decorative charts, fake figures, lorem text, default component-library shadows and colours, em dashes in copy.

**Done when all are true:**
1. Screenshots of `/`, findings, approve, receipt and a refusal at 1440 and 390 are reviewed side by side and look like one product.
2. A person who has never seen Rell reads the hero for five seconds and says what it does.
3. Every string on screen matches 9.1 to 9.10 or is a value filled by code.
4. Every state in 10.4 exists and was opened at least once.
5. No layout shift on load. Lighthouse accessibility 95 or higher on `/` and findings.
6. Fonts are self-hosted through the framework, with no flash of fallback type.

**Build order for the interface:** tokens and type first, then the finding row, tag and motif components, then findings and approve, then receipt, then the landing page, which reuses the real components. Review screenshots after each, and fix before moving on.

---

## 10. User flows, screens and states

### 10.1 Check and propose

```mermaid
sequenceDiagram
  actor O as Owner
  participant W as Web app
  participant S as Rell server
  participant M as Mirror node and SaucerSwap
  participant SC as Scout
  participant CK as Checker
  participant H as HCS topic
  O->>W: Type account ID, Check my account
  W->>S: GET /api/check/{id}
  S->>M: balance, staking, airdrops, allowances, tokens, pools, quotes
  S-->>W: findings with code verdicts and refusals
  O->>W: Connect wallet, sign message
  W->>S: signed challenge
  S->>SC: facts and allowed options
  SC-->>S: choice and reason per finding
  S->>CK: same facts, without Scout's reason
  CK-->>S: own choice, veto or agree
  S->>H: proposed, refused and vetoed records
  S-->>W: proposals
```

### 10.2 Approve and execute

```mermaid
sequenceDiagram
  actor O as Owner
  participant W as Web app
  participant WL as Wallet
  participant S as Rell server
  participant H as Hedera network
  O->>W: Approve
  W->>S: build step k
  S->>S: refresh quote, re-run guards, simulate
  S-->>W: frozen transaction bytes
  W->>W: decode bytes, compare with the card
  W->>WL: hedera_signTransaction
  WL-->>W: signature
  W->>S: signature
  S->>S: verify signature covers the same body, re-run guards
  S->>H: submit
  S->>H: read receipt and record from mirror node
  S->>H: HCS executed or failed record
  S-->>W: result with before and after
```

### 10.3 Plans with more than one step

| Plan | Steps (each one wallet approval) |
|---|---|
| Claim and swap | claim, approve exact amount to router, swap |
| Claim and keep | claim |
| Deposit by buying | associate HBARX if the account has no free slot, swap HBAR to HBARX |
| Deposit by minting | associate HBARX if needed, `stake()` |
| Exit by selling | approve exact HBARX to router, swap HBARX to HBAR |
| Exit by unstaking | approve exact HBARX to Stader, `unStake()`, then after the wait `withdraw()` |
| Revoke | one allowance transaction, batching up to 20 entries |
| Native staking | one account update touching only the staking field |

### 10.4 Screens and states

Every state listed MUST exist.

| Route | Purpose | States |
|---|---|---|
| `/` | Landing and account input | default; invalid ID; submitting |
| `/a/{accountId}` | Read-only findings | loading; not found; nothing found; airdrops list; idle HBAR (eligible, below minimum, already working); allowances list; multi-signature account; data source down; partial data (one source down, labelled) |
| `/connect` | Wallet and message | idle; connecting; wrong network; unsupported wallet; signing; declined; verified; account differs from the checked one |
| `/me` | Proposals inbox | thinking; model down; proposals; refusals (collapsed, count shown); vetoed; empty; stale proposal |
| `/me/approve/{decisionId}` | Approve sheet | ready; amount editing; over limit; building; waiting for wallet; declined; timeout; re-checking; refused after signing; sending; unknown; success; failed; stopped midway |
| `/me/holdings` | HBARX position and exit | none; holding; exit routes with both numbers; unstake pending with time left; ready to withdraw; withdrawn |
| `/me/limits` | Limits | view; editing; validation error; signing; saved |
| `/me/activity` | Own history | empty; list; each with HCS sequence number and explorer link |
| `/me/notify` | Telegram | not linked; link code; linked; unlinked |
| `/audit` | Public trail from the topic | loading; empty; records; verification passed; verification failed with the failing record |
| `/agents` | Scout and Checker identities | identity records; account links |
| `/proof` | Mainnet actions by the builder and by others, counted apart | loading; empty; list |
| `/status` | Dependencies | each up, degraded or down with last check time |
| `/limits` | What Rell can and cannot do | static, mirrors sections 14 and 19 |

---

## 11. Features and acceptance criteria

### F1. Read-only account check
- **AC1.1** For any account ID on the configured network, show balance, staking status, pending airdrops (all pages), HBAR, token and NFT allowances. (T-F1-1)
- **AC1.2** No wallet and no signature needed. Rate limited per IP. (T-F1-2)
- **AC1.3** Each airdrop shows token ID, name rendered as plain text, amount in token units, and the code verdict. (T-F1-3)
- **AC1.4** If a source is down, the affected section says so and no verdict is invented. (T-F1-4)

### F2. Prove ownership
- **AC2.1** Proposals and approvals require a signed one-time challenge verified against the account key read from the mirror node, for ED25519 and ECDSA keys. **[to verify]** the exact message prefix of `hedera_signMessage` in HIP-820. (T-F2-1)
- **AC2.2** A threshold or key-list account is detected and put in findings-only mode. (T-F2-2)

### F3. Airdrop decisions
- **AC3.1** Each pending fungible airdrop gets exactly one of: claim and swap, claim and keep, leave, with a reason code. (T-F3-1)
- **AC3.2** Pending NFTs default to leave; the owner may claim a chosen NFT, up to 10 per claim transaction. (T-F3-2)
- **AC3.3** Before proposing a claim, the sender's balance is checked. (T-F3-3)
- **AC3.4** "Leave" sends nothing onchain. The product never says it rejected a pending airdrop: a recipient cannot reject one that is still pending. **[to verify]** against HIP-904. (T-F3-4)
- **AC3.5** The owner may pick another candidate that code allowed. The record marks it as the owner's choice and never as the agent's. (T-F3-5)

### F4. Claim and swap
- **AC4.1** The claim, exact approval and swap run as three owner-signed steps, each verified on the mirror node before the next is built. (T-F4-1)
- **AC4.2** The swap's `amountOutMin` equals the shown minimum; the recipient is the owner's EVM address as read from the mirror node; the deadline is at most 180 seconds out. (T-F4-2)
- **AC4.3** After a successful swap the router allowance for that token reads zero. If a plan stops after the approval, Rell offers to remove it and shows it on the allowance list. (T-F4-3)

### F5. Idle HBAR and liquid staking deposit
- **AC5.1** Reserve and eligible idle amount follow section 12.5 exactly. (T-F5-1)
- **AC5.2** Both routes are quoted for every proposal and the card shows both numbers. (T-F5-2)
- **AC5.3** Mint route is disabled when `paused()` is true or the simulation fails; market route is disabled when the buy price is more than 0.5% worse than the redemption rate or the pool fails the liquidity rule. (T-F5-3)
- **AC5.4** After execution the HBARX received comes from the mirror node record and is compared with the minimum. (T-F5-4)

### F6. Exit from HBARX
- **AC6.1** The holdings page quotes both exits and shows the wait for unstaking. (T-F6-1)
- **AC6.2** Selling on SaucerSwap works end to end on mainnet. (T-F6-2)
- **AC6.3** Unstaking works end to end, including `withdraw` on `0.0.1412465` after the wait. **[to verify]** the wait length and the call, by running it with 5 HBAR on Saturday and withdrawing Sunday. (T-F6-3)

### F7. Native staking
- **AC7.1** Proposed when the account stakes to nothing, to a node that declines rewards, or to a node no longer listed. (T-F7-1)
- **AC7.2** The node is chosen by code from `/api/v1/network/nodes`: rewards not declined, stake below its maximum, lowest ratio of stake to maximum. (T-F7-2)
- **AC7.3** The transaction changes the staking field only. The verifier rejects any account update that sets a key, memo or other property. (T-F7-3)

### F8. Allowances
- **AC8.1** Each live allowance shows spender, whether it is in the known registry, remaining amount, reachable value in HBAR and last use found. (T-F8-1)
- **AC8.2** Revoke sets HBAR and fungible allowances to zero and removes NFT approvals; up to 20 entries per transaction. (T-F8-2)
- **AC8.3** The list refreshes from the mirror node after execution and the revoked entry is gone. (T-F8-3)

### F9. Decision engine
- **AC9.1** Code produces the candidate list and refusals; a model response that names anything outside the list is rejected. (T-F9-1)
- **AC9.2** Checker runs without Scout's reason or choice and can only agree, veto, or move to a safer candidate. (T-F9-2)
- **AC9.3** The same inputs and recorded model responses reproduce the same proposals. (T-F9-3)
- **AC9.4** With the model unavailable, nothing is proposed. (T-F9-4)

### F10. Approval and execution
- **AC10.1** The web app decodes the bytes and refuses to pass them to the wallet unless type, accounts, contract, function, amounts and minimum match the card. (T-F10-1)
- **AC10.2** The server submits only if the signature verifies over the exact body it built and every guard passes again. (T-F10-2)
- **AC10.3** Each step has an idempotency key; one step per account is in flight; an unknown outcome is polled until the transaction ID is found or its validity window has passed. (T-F10-3)

### F11. Spending limits and refusals
- **AC11.1** Per-action and 24-hour limits count the HBAR value of everything leaving the account: HBAR deposited and the HBAR value of tokens sold. Fees are shown and not counted. (T-F11-1)
- **AC11.2** Changing a limit needs a signed message and is recorded on HCS. (T-F11-2)
- **AC11.3** Every refusal code in 9.6 is reachable by a test. (T-F11-3)

### F12. HCS audit trail
- **AC12.1** Every proposal, refusal, veto, limit change, approval, submission, result and paid data call is a record in the schema of 17.3. (T-F12-1)
- **AC12.2** The proposed record is on the topic before the Approve button is enabled. (T-F12-2)
- **AC12.3** Each executed transaction carries the memo `rell:{decisionId}`. (T-F12-3)
- **AC12.4** `pnpm verify:audit --topic <id>` needs no key and checks: every result has an earlier proposal and, where a model chose, a Checker record that did not veto (owner choices are marked); the transaction exists, succeeded as recorded, carries the memo and was paid by the matching account; no executed amount exceeds the recorded limit. (T-F12-4)

### F13. Watching and notices (reacts to live data)
- **AC13.1** For connected owners, every 5 minutes: new pending airdrops, balance changes, new allowances, HBARX rate and pause state, pool depth for held positions. (T-F13-1)
- **AC13.2** A new or changed verdict creates a proposal and, if linked, a Telegram message with a link. Telegram cannot approve anything. (T-F13-2)
- **AC13.3** An open proposal is withdrawn, with an HCS record, when its numbers drift past the tolerance. (T-F13-3)

### F14. Paid data through x402
- **AC14.1** Before any proposal that moves 50 HBAR or more, Scout buys an HBAR price over x402 with its own account and compares it with the SaucerSwap HBAR to USDC quote. A gap above 5% refuses with `price_disagreement`. (T-F14-1)
- **AC14.2** The settlement transaction ID, price and cost are recorded on HCS and shown on the card. (T-F14-2)
- **AC14.3** Scout spends at most 0.20 USDC a day; one paid read is reused for 10 minutes. (T-F14-3)
- **AC14.4** If payment or the service fails, proposals that need it are held, not sent without it, unless the fallback source (D9) succeeds. (T-F14-4)

### F15. Agent identity (HCS-14)
- **AC15.1** Scout and Checker each have their own Hedera account and an HCS-14 `uaid:aid` computed from the six canonical fields, published as the first records of the topic. (T-F15-1)
- **AC15.2** Every record names the acting agent's identifier and is submitted and paid by that agent's account. (T-F15-2)

### F16. Proof, status and limits pages
- **AC16.1** `/proof` is rebuilt from chain data and separates the builder's accounts (listed in the repo) from all others. (T-F16-1)
- **AC16.2** `/status` shows mirror node, SaucerSwap API, quote path, Stader pause flag, model, facilitator and price service. (T-F16-2)

---

## 12. How the agent decides

### 12.1 Division of work

| Step | Done by | Output |
|---|---|---|
| Read account, tokens, pools, rates | code | typed facts with source and time |
| Spam, impersonation, market, pause and key checks | code | hard refusals that no model can lift |
| Amounts, fees, minimums, routes, reserve, limits | code | numbers |
| Candidate options per finding | code | for example `leave`, `claim_keep`, `claim_swap` |
| Choose, order the plan, explain | **Scout** (model) | one candidate per finding with a reason |
| Independent judgement | **Checker** (model, separate account, separate prompt, a second model if available) | agree, veto, or a safer candidate |
| Final gate | code | proposal or refusal |
| Build, verify, submit | code | transaction |

Safety order within each kind of finding, safest first:

| Finding | Order |
|---|---|
| Airdrop | `leave`, `claim_swap`, `claim_keep` |
| Idle HBAR | `no_deposit`, `deposit(25%)`, `deposit(50%)`, `deposit(75%)`, `deposit(100%)` |
| Allowance | `revoke`, `keep` |
| Staking | `no_change`, `native_stake` |

`claim_swap` ranks safer than `claim_keep` because it ends price exposure at once, at a higher fee. Checker may only move toward the start of a row. A veto means no transaction at all for that finding and always wins. A disagreement is shown to the owner and recorded.

**Where judgement is real** (code finds two or more allowed options):

1. A reviewed token worth more than the swap fee: sell now or keep.
2. Eligible idle HBAR: how much of it to deposit (0, 25, 50, 75 or 100%), given the last 30 days of outflows, recent activity and existing HBARX.
3. An allowance to a known contract that was used recently and can reach a moderate amount: keep or revoke.
4. Order of a plan when the 24-hour limit cannot fit everything.

Where code finds only one allowed option, Rell does not ask a model to pretend to choose. `leave` and `no_deposit` are always allowed, so every swap and deposit is a model's choice between at least two options.

### 12.2 Model contract

- Input: JSON with facts and candidates. Token names, symbols and memos are **not** included for refused tokens. For others they are included as quoted data fields, length capped at 32 characters, with lookalikes folded.
- Output, validated with zod: `{findingId, candidateId, reason (at most 280 characters), confidence: low|medium|high}`. Checker: `{findingId, verdict: agree|veto|safer, candidateId?, reason}`.
- Invalid output: one retry, then no proposal for that finding.
- `confidence: low` on any option other than the safest turns it into the safest.
- The reason is checked: every number in it must appear in the facts. Otherwise the reason is replaced by the code template and the record notes it.

### 12.3 Airdrop verdict rules (code)

Evaluate in order. The first failure is the verdict.

1. Lure text (section 13.2): `leave`, code `lure`.
2. Impersonation (13.3): `leave`, `impersonation`.
3. Token deleted or paused: `leave`, `unknown_token`.
4. Sender no longer holds the amount: `leave`, `sender_gone`.
5. No SaucerSwap listing or no V1 pool against HBAR: `leave`, `unknown_token`.
6. Custom fractional or fixed fees on the token: swap not allowed, `custom_fee_token`.
7. Expected output at most the cost of claiming (0.02 HBAR): `leave`, `fees_exceed_value`.

If it survives, the swap candidate is allowed only if all hold:

### 12.4 Swap thresholds

| Rule | Value |
|---|---|
| HBAR side of the pool, token reviewed by SaucerSwap (`dueDiligenceComplete`) | at least 10,000 HBAR |
| HBAR side of the pool, token not reviewed | at least 50,000 HBAR, and the card says "not reviewed by SaucerSwap" |
| Price impact, `amountIn / (reserveIn + amountIn)` | at most 1.5% (owner limit) |
| Expected HBAR | at least `max(20, 5 x estimated fees)` |
| Slippage tolerance, sets `amountOutMin` | 1.0% below the quote (owner limit) |
| Drift between approval and submission | refuse if the fresh quote is below `amountOutMin` |
| Second price (GeckoTerminal token price) | within 5% of SaucerSwap; missing means refuse for unreviewed tokens |
| Limits | per action and per 24 hours |

`claim_keep` is allowed only for reviewed tokens whose value exceeds the claim fee, and the card states that holding is price exposure.

The second price is a sanity check. GeckoTerminal indexes SaucerSwap pools, so it is not an independent market.

### 12.5 Idle HBAR rules (code)

```
reserve   = max(ownerFloor (100), 1.5 x largest single outgoing HBAR in the last 30 days, 20)
idle      = balance - reserve - HBAR already committed to open proposals
rLst      = 30 day annualized growth of getExchangeRate()
rNative   = network maximum reward rate (about 1.81%)
roundTrip = entry fee (chosen route) + association if needed + exit by unstaking
            (approve 1.18 + unStake 0.28 + withdraw [to verify])
breakeven(amount) = roundTrip / (amount x (rLst - rNative) / 365)      in days
minDeposit = max(300, smallest amount with breakeven <= 90 days)
maxDeposit = min(idle, perActionLimit, remaining24hLimit)
```

- Offer deposit candidates only if `maxDeposit >= minDeposit` and `rLst > rNative + 1 point`. Candidate amounts are 25, 50, 75 and 100% of `maxDeposit`, rounded down to whole HBAR, dropping any below `minDeposit`.
- Pool premium guard: market route allowed only if HBAR paid per HBARX is at most 0.5% above the redemption rate, and the pool passes the reviewed token liquidity rule.
- Rate sanity: refuse deposits if the redemption rate fell compared with 24 hours earlier.
- Route: `netMarket = quoteHBARX - swapFee/rate`, `netMint = amount/rate - mintFee/rate`. Take the larger. On a tie within 0.05 HBARX take the market route (one fewer contract path to unwind).
- Native staking candidate is offered alongside, for the whole account, whenever AC7.1 applies. It costs under 0.01 HBAR and moves nothing.

### 12.6 Allowance rules (code)

```
reachable = min(remaining allowance, owner balance of that asset), valued in HBAR
known     = spender in the registry of 18.1
lastUse   = newest transfer in 90 days with is_approval = true from the owner involving that spender
```

| Case | Code result |
|---|---|
| Spender is the WHBAR contract or a deprecated router | `revoke` only candidate |
| Unknown spender, reachable above 0 | `revoke` only |
| Unknown spender, reachable 0 | candidates `revoke`, `keep` |
| NFT approval for all serials to unknown spender while holding any | `revoke` only |
| Known spender, reachable below 2 x revoke fee (about 2.4 HBAR) | `keep` only, with "not worth the fee today" and a warning if the limit is large |
| Known spender, reachable above that, not used in 30 days | candidates `revoke`, `keep` |
| Known spender, used in the last 30 days | candidates `keep`, `revoke` |

How a spender is identified from mirror data for last use: **[to verify]** that transfer records expose the spender as the transaction payer or contract caller. Check by reading T4's record. If not derivable, show "last use unknown" and treat as not used.

### 12.7 Failure of the thinking part

If either model is unavailable, times out (30 seconds) or returns invalid output twice, Rell proposes nothing for those findings and says so. Findings and hard refusals still show. It never falls back to executing a default.

### 12.8 Worked examples (numbers measured 5 December, owner limits at defaults)

**A. Airdrop worth selling.** A pending token not reviewed by SaucerSwap, quoted at 400.1 HBAR, pool 50,875 HBAR, impact 0.79%. Fees: claim 0.02, approve 1.18, swap about 1.86, total 3.06. Passes: pool at least 50,000; impact under 1.5%; 400.1 is at least max(20, 15.3). `amountOutMin` = 396.09 HBAR. Scout: `claim_swap`. Checker: agree, or veto if the second price is missing. Card says "not reviewed by SaucerSwap".

**B. Lure.** `Hederɑ Rewɑrd`, memo with a lookalike link. Rule 1. `leave`, `lure`. No model sees the text.

**C. Thin pool.** A token quoted at 20.7 HBAR with 25 HBAR in the pool. Refused `thin_pool`.

**D. Worth less than moving it.** A reviewed token worth 0.01 HBAR. Rule 7: `leave`, `fees_exceed_value`.

**E. Idle HBAR.** Balance 1,500, not staking, largest payment in 30 days 120. Reserve = max(100, 180, 20) = 180. Idle = 1,320. `maxDeposit` = 1,000 (per-action limit). With rLst 5.94%, rNative 1.81%, round trip about 3.0 HBAR for the market route: breakeven at 300 HBAR is about 88 days, so `minDeposit` = 300. Candidates 500, 750, 1,000 (250 dropped). Routes for 1,000 HBAR: market quote 690.37 HBARX less 0.28 for the fee = 690.09; mint 690.18 less 0.97 = 689.21. Market wins by 0.88 HBARX. For 10,000 HBAR the measured margin shrank to under 0.1 HBARX, so the answer changes with size and time.

**F. Allowance, unknown spender.** Unlimited HBAR allowance to an unregistered contract, balance 900 HBAR: reachable 900. `revoke` only.

**G. Allowance, known and quiet.** SaucerSwap router can take up to 5,000 of a token the owner no longer holds: reachable 0. `keep`, "not worth 1.18 HBAR today. It can spend this token if you receive it again."

**H. Refusal after approval.** The owner approves a sale at minimum 396.09. Before submission the quote is 371. Refused `slippage`. Nothing sent, record written.

---

## 13. Spam and scam token safety

### 13.1 Principles

1. Claiming is irreversible and adds the token to the account. Doubt means leave.
2. Leaving costs the owner nothing.
3. Token text is hostile input.

### 13.2 Lure detection (code)

Fold name, symbol and memo: Unicode NFKD, remove variation selectors and zero-width characters, map confusables to a skeleton (UTS #39 table), lowercase. A token is a lure if the skeleton contains a URL or a domain shape, or any of: `claim`, `reward`, `voucher`, `airdrop at`, `visit`, `whitelist`, `incentive`; or if the original mixes scripts inside one word. NFT metadata URIs are not fetched; their on-ledger text is checked the same way. A false positive costs only an unclaimed airdrop, and the card offers "Show me why".

Overrides: only for tokens in SaucerSwap's reviewed list, which skip the word rule but not the lookalike rule.

### 13.3 Impersonation

If the skeleton of a symbol or name equals that of a reviewed token or of `HBAR`, `ℏ`, `USDC`, `SAUCE`, `HBARX`, `WHBAR`, and the token ID differs, refuse.

### 13.4 Token control flags

Freeze, wipe, pause and KYC keys are shown on the card. An unreviewed token with any of them can only be `claim_swap` (sell at once) or `leave`, never `claim_keep`. Admin and supply keys are shown under "Why?".

### 13.5 Display and model hygiene

- Token text renders as plain text. Links are never clickable; `://` is shown as `[:]//`.
- Strict Content Security Policy; no token images fetched from token metadata.
- Refused tokens' text never reaches a model (12.2).

### 13.6 What this does not catch

A token with an innocent name, a real pool seeded to look deep, and a later withdrawal of liquidity. The pool size rule, immediate sale and minimum output limit the damage to the claim and approve fees, or to a sale at no less than the shown minimum.

---

## 14. Signing model and custody

### 14.1 Keys

| Key | Held by | Can do |
|---|---|---|
| Owner account key | The owner's wallet only | Everything on the owner's account |
| Scout account key | Rell server, encrypted at rest | Spend Scout's own HBAR and USDC: HCS messages, x402 payments |
| Checker account key | Rell server, separate secret | Spend Checker's own HBAR: HCS messages |
| Demo test keys | Builder's local `.env`, feasibility scripts only | Test accounts with small balances |

Keep under 50 HBAR and 2 USDC in each agent account.

### 14.2 How execution works

1. Server builds and freezes the transaction with the **owner** as payer, a 180 second validity and memo `rell:{decisionId}`.
2. Web app decodes it independently and compares with the card.
3. Wallet signs with `hedera_signTransaction` and returns the signature.
4. Server verifies the signature over the same body bytes, re-checks guards, submits.

**Fallback if the wallet only offers `hedera_signAndExecuteTransaction`** (the method HashScan uses): the wallet submits. Rell's post-approval check cannot run, so protection rests on the minimum output, the 180 second window and a fresh build at the moment of the click. The approve sheet says which path is in use, and the HCS record names it.

Between signature and submission Rell holds a signed transaction. It can submit it or drop it. It cannot change it, and it expires within 180 seconds.

### 14.3 What the agent can never do on the owner's account (enforced by the transaction verifier, one function with its own tests)

- Sign for the owner, or ask for the owner's key or recovery phrase.
- Create an allowance to any account other than the SaucerSwap V1 router (exact amount, for a sale in the same plan) or Stader's contract (exact HBARX, for an unstake).
- Create any HBAR allowance, or any NFT approval.
- Transfer HBAR, tokens or NFTs to anyone. No transfer transaction type is allowed at all.
- Call any contract or function outside: V1 router `swapExactETHForTokens`, `swapExactTokensForETH`; Stader `stake`, `unStake`, `withdraw`.
- Set a swap recipient other than the owner.
- Change the owner's keys, memo, auto-renew account or any property except the staking target.
- Send any transaction type outside: token claim airdrop, token associate (HBARX or the claimed token), allowance approve and delete, contract call, account update (staking only).
- Exceed the per-action or 24-hour limit.

### 14.4 What a compromised Rell server could do

It could show a false card and ask for a signature, or swap the web app's checks. It cannot move anything without the owner's wallet showing a transaction and the owner approving it. The owner's wallet prompt is the last line of defence, and the approve sheet tells them to read it. Stated on `/limits` and in the README.

---

## 15. Architecture

### 15.1 System

```mermaid
flowchart LR
  subgraph Owner
    BR[Browser]
    WL[Wallet: HashPack]
    TG[Telegram]
  end
  subgraph Rell
    WEB[Web app]
    API[API]
    SCAN[Scanner and watcher]
    POL[Policy engine and verifier]
    SC[Scout agent]
    CK[Checker agent]
    EX[Builder and submitter]
    AUD[HCS writer]
    DB[(Postgres)]
  end
  subgraph Data
    MN[Mirror node]
    SSA[SaucerSwap REST API]
    GT[GeckoTerminal]
    X4[x402 price service and Blocky402]
    LLM[Model API]
  end
  subgraph Hedera
    RT[SaucerSwap V1 router]
    ST[Stader HBARX contracts]
    HIP[Native: airdrop claim, allowances, staking]
    HCS[HCS topic]
  end
  BR --> WEB --> API --> DB
  WEB <--> WL
  SCAN --> MN
  SCAN --> SSA
  SCAN --> GT
  API --> POL
  POL --> SC --> LLM
  POL --> CK --> LLM
  SC --> X4
  POL --> EX
  EX --> RT
  EX --> ST
  EX --> HIP
  AUD --> HCS
  POL --> AUD
  EX --> AUD
  SCAN --> TG
```

### 15.2 Decision state machine

```mermaid
stateDiagram-v2
  [*] --> found
  found --> refused: hard rule
  found --> weighing: candidates exist
  weighing --> vetoed: checker veto
  weighing --> proposed: agreed or safer
  weighing --> held: model or paid data unavailable
  proposed --> withdrawn: numbers drifted or stale
  proposed --> declined: owner says not now
  proposed --> building: approve
  building --> refused: guard fails
  building --> awaiting_signature
  awaiting_signature --> declined: wallet rejects
  awaiting_signature --> expired: 180 s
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

### 15.3 Repo layout

```
rell/
  apps/web/            Next.js App Router, wallet connection, byte decoder and card comparison
  apps/server/         API, scanner, watcher, executor, notifier (one long-running Node process)
  packages/core/       types, rules (airdrop, idle, allowance), limits, lure detection, breakeven maths
  packages/hedera/     mirror client, quotes, pool reads, transaction builders, verifier, HCS, HCS-14
  packages/agents/     Scout, Checker, schemas, prompts, model client, x402 client
  packages/db/         schema and migrations
  scripts/             feasibility T1 to T8, seed-demo, verify-audit, replay-sample
  docs/                spec/, architecture.md, security.md, runbook.md, ai-usage.md
  .github/workflows/   ci.yml, secrets.yml, codeql.yml
  .env.example  LICENSE  README.md  SECURITY.md
```

### 15.4 Stack (pin exact versions in the lockfile)

Node 22, TypeScript strict, pnpm workspaces, `@hiero-ledger/sdk` (2.90.x in the server, the wallet library's pin in the web app, section 2.4), `@hashgraph/hedera-wallet-connect` 2.1.3, `@reown/appkit`, `@x402/hedera` and `@x402/fetch` 2.33.0, `@hashgraphonline/standards-sdk` 0.1.x for HCS-14, ethers v6 for ABI encoding, Next.js, React, zod, Drizzle, Postgres 16, Vitest, fast-check, Playwright. The Hedera Agent Kit 4.x may be used for its return-bytes tools if it fits the verifier; the verifier is authoritative either way.

No smart contract of Rell's own is deployed. Native services and two existing protocols do the work, and a new unaudited contract would add risk without adding a capability.

---

## 16. Data model (Postgres)

Money as `numeric(38,0)` base units. Times `timestamptz`.

| Table | Key columns |
|---|---|
| `owners` | `id`, `account_id unique`, `network`, `evm_address`, `key_type`, `verified_at`, `acct_salt` |
| `auth_challenges` | `id`, `account_id`, `nonce`, `expires_at`, `used_at` |
| `sessions` | `id`, `owner_id`, `token_hash`, `expires_at` |
| `limits` | `owner_id`, `per_action_hbar`, `per_day_hbar`, `reserve_floor`, `max_impact_bps`, `slippage_bps`, `signed_message`, `updated_at` |
| `scans` | `id`, `account_id`, `at`, `facts jsonb`, `sources jsonb`, `inputs_hash` |
| `token_facts` | `token_id`, `listed`, `reviewed`, `pool_id`, `reserve_hbar`, `reserve_token`, `flags jsonb`, `lure_reason`, `at` |
| `findings` | `id`, `scan_id`, `owner_id`, `kind` (airdrop, idle_hbar, allowance, native_stake), `ref jsonb`, `fingerprint unique per owner`, `state` |
| `candidates` | `id`, `finding_id`, `code`, `params jsonb`, `numbers jsonb`, `allowed`, `refusal_code` |
| `decisions` | `id`, `finding_id`, `candidate_id`, `scout jsonb`, `checker jsonb`, `final`, `reason`, `state`, `created_at`, `expires_at` |
| `steps` | `id`, `decision_id`, `ordinal`, `kind`, `idempotency_key unique`, `body_hash`, `tx_id`, `signing_path`, `state`, `min_out`, `result jsonb`, `fee_charged`, `error_code` |
| `spend_ledger` | `owner_id`, `step_id`, `hbar_value`, `at` |
| `hcs_records` | `id`, `topic_id`, `sequence`, `type`, `decision_id`, `agent`, `payload jsonb`, `submitted_at`, `confirmed_at` |
| `paid_calls` | `id`, `url`, `network`, `amount`, `settlement_tx`, `response_hash`, `price`, `at` |
| `agents` | `name`, `account_id`, `uaid`, `identity_sequence` |
| `telegram_links` | `owner_id`, `chat_id_enc`, `link_token_hash`, `linked_at` |
| `health_checks` | `dependency`, `status`, `latency_ms`, `at` |

Constraints: a partial unique index allows one step per owner in `awaiting_signature`, `rechecking`, `submitted` or `unknown`. `spend_ledger` is written in the same database transaction that moves a step to `submitted`, and reversed only on a confirmed failure or expiry.

---

## 17. APIs and integrations

### 17.1 Rell API

| Method and path | Auth | Purpose |
|---|---|---|
| `GET /api/check/{accountId}` | none, 20/min/IP | findings and code verdicts |
| `POST /api/auth/challenge`, `POST /api/auth/verify` | none | message sign-in, HttpOnly cookie |
| `POST /api/scans` | cookie | scan and run agents |
| `GET /api/decisions` | cookie | proposals, refusals, vetoes |
| `POST /api/decisions/{id}/choice` | cookie | choose another allowed candidate or amount, marked as the owner's choice |
| `POST /api/decisions/{id}/steps/next` | cookie | build, return bytes |
| `POST /api/steps/{id}/signature` | cookie | submit after checks |
| `POST /api/steps/{id}/wallet-submitted` | cookie | fallback path: record transaction ID |
| `POST /api/decisions/{id}/decline` | cookie | not now |
| `GET /api/holdings`, `POST /api/holdings/exit` | cookie | HBARX position and exit plan |
| `GET, PUT /api/limits` | cookie, `PUT` needs signed message | limits |
| `POST /api/telegram/link` | cookie | single-use link |
| `GET /api/audit`, `GET /api/proof`, `GET /api/status`, `GET /healthz`, `GET /api/agents` | none | public pages |
| `POST /webhooks/telegram` | secret header | bot updates |

Errors: `{ "error": { "code", "message", "requestId" } }`. Codes include every refusal code in 9.6 plus `invalid_account`, `not_found`, `not_owner`, `rate_limited`, `source_unavailable`, `model_unavailable`, `conflict`, `internal`.

### 17.2 External integrations

| System | Calls | Notes |
|---|---|---|
| Mirror node `https://mainnet-public.mirrornode.hedera.com` (testnet: `https://testnet.mirrornode.hedera.com`) | `/api/v1/accounts/{id}`, `/accounts/{id}/airdrops/pending`, `/allowances/crypto`, `/allowances/tokens`, `/allowances/nfts`, `/tokens/{id}`, `/tokens/{id}/balances`, `/transactions`, `/contracts/call`, `/contracts/results/{hash}`, `/network/nodes`, `/network/stake`, `/network/exchangerate`, `/topics/{id}/messages` | Back off on 429. Zero 429s in the 179 account sample with about 8 requests a second at most. A commercial mirror provider is the fallback **[to verify]** |
| SaucerSwap REST | `/tokens`, `/pools`, `/v2/pools`, `/stats/sss` | no key today; cache 60 seconds |
| SaucerSwap V1 router | `getAmountsOut`, `swapExactETHForTokens`, `swapExactTokensForETH` | simulation through `/contracts/call` with `from` and `estimate`. Measured: a 100 HBAR to HBARX swap and a `stake()` both simulate |
| Stader | `getExchangeRate`, `paused`, `stake`, `unStake`, `withdraw` | 18.2 |
| GeckoTerminal | `/api/v2/simple/networks/hedera-hashgraph/token_price/{evmAddress}` | **[to verify]** free rate limit |
| x402 price service | `GET https://usevouch.fly.dev/v1/price?pair=HBAR-USDC` | third party, small; 5,000 units of USDC `0.0.456858` on `hedera:mainnet`; facilitator `https://api.blocky402.com`, fee payer `0.0.10571514`; client `@x402/hedera` |
| x402 fallback | CoinGecko `https://pro-api.coingecko.com/api/v3/x402/...`, USDC on Base | needs a Base wallet with about 0.5 USDC |
| WalletConnect | `hedera_signMessage`, `hedera_signTransaction`, `hedera_signAndExecuteTransaction` | HashPack's developer page lists allowance, associate, contract execute and others, and does not list airdrop claim; the page is old. HashScan sends claims through the wallet **[to verify]** T8 |
| Model API | tool or JSON schema output | two roles |
| Telegram Bot API | `setWebhook`, `sendMessage` | notices only |

### 17.3 HCS record schema

One topic. Submit key: key list with threshold 1 of the Scout and Checker keys. No admin key, so the topic cannot be changed or deleted. Each record is JSON under 1,024 bytes.

```json
{
  "v": 1,
  "t": "proposed",
  "d": "dec_01J...",
  "agent": "uaid:aid:...",
  "acct": "sha256:...",
  "kind": "airdrop",
  "action": "claim_swap",
  "asset": "0.0.731861",
  "amt": "1000000000",
  "min": "15840000000",
  "rules": ["pool_ok", "impact_ok", "value_ok", "price_ok", "limit_ok"],
  "code": null,
  "why": "Deep pool, small price move, worth far more than the fees.",
  "in": "sha256:...",
  "x402": "0.0.10571514@1796430000.000000000",
  "tx": null,
  "at": "2026-12-05T10:00:00Z"
}
```

`t` is one of: `identity`, `limits`, `proposed`, `refused`, `vetoed`, `withdrawn`, `approved`, `declined`, `submitted`, `executed`, `failed`, `expired`, `paid_data`.

**Privacy:** `acct` is a salted hash. Executed records name a transaction ID, which reveals the account. The connect screen says: "Rell writes its decisions to a public Hedera topic. Anyone can link executed actions to your account." The owner accepts this before the first scan with agents. No names, messages or Telegram data are ever written.

### 17.4 Agent identity

HCS-14 `uaid:aid`: SHA-384 over the canonical JSON of `registry`, `name`, `version`, `protocol`, `nativeId`, `skills`, encoded Base58, followed by `;uid=0;registry=...;proto=...;nativeId=hedera:mainnet:0.0.x` (https://hol.org/docs/standards/hcs-14/). The published page has small inconsistencies in key order and examples, so compute with `@hashgraphonline/standards-sdk` and store the input JSON next to the identifier. Proposed values: `registry: "self"`, `name: "rell-scout"` or `"rell-checker"`, `version: "1.0.0"`, `protocol: "a2a"`, `skills: []`. **[to verify]** accepted values for `protocol` and `skills` in the SDK.

---

## 18. Contracts, tokens, constants and fees

### 18.1 Hedera mainnet registry

| Name | ID | EVM address | Source and check |
|---|---|---|---|
| SaucerSwap V1 Router V3 (swap and only sale spender) | `0.0.3045981` | `0x00000000000000000000000000000000002e7a5d` | SaucerSwap contracts page; quote and use measured |
| SaucerSwap V1 Factory | `0.0.1062784` | `0x0000000000000000000000000000000000103780` | SaucerSwap contracts page |
| SaucerSwap V2 SwapRouter (known spender, not called) | `0.0.3949434` | | SaucerSwap contracts page |
| SaucerSwap router with fee (known spender) | `0.0.6755814` | | SaucerSwap contracts page |
| SaucerSwap V2 position manager (known spender) | `0.0.4053945` | | SaucerSwap contracts page |
| Deprecated V1 routers (revoke) | `0.0.1461860`, `0.0.1062787` | | SaucerSwap contracts page |
| SaucerSwap V2 QuoterV2 (not used, 2.2) | `0.0.3949424` | `0x00000000000000000000000000000000003c4370` | measured 429 |
| SaucerSwap Masterchef (known spender) | `0.0.1077627` | | SaucerSwap contracts page |
| SaucerSwap Mothership, SAUCE staking (known spender) | `0.0.1460199` | | SaucerSwap contracts page |
| WHBAR contract (never touch; allowance means revoke) | `0.0.1456985` | | SaucerSwap advisory |
| WHBAR token (used in swap paths) | `0.0.1456986` | `0x0000000000000000000000000000000000163b5a` | SaucerSwap contracts page |
| SAUCE | `0.0.731861` | `0x00000000000000000000000000000000000b2ad5` | SaucerSwap contracts page |
| USDC | `0.0.456858` | | mirror node: "USD Coin", 6 decimals, treasury `0.0.439909`. **[to verify]** against Circle's published Hedera token ID |
| HBARX token | `0.0.834116` | | mirror node: 8 decimals, no custom fees |
| Stader staking (current) | `0.0.1412503` | `0x0000000000000000000000000000000000158d97` | measured: not paused, in use; also HBARX treasury |
| Stader undelegation (current) | `0.0.1412465` | `0x0000000000000000000000000000000000158d71` | observed receiving HBAR from `unStake` and serving `0x2e1a7d4d` calls **[to verify]** against Stader docs |
| Stader staking (old, paused, never call) | `0.0.1027588` | | measured `paused()` true |
| HBARX/HBAR V1 pool | `0.0.1463739` | | SaucerSwap API |
| SAUCE/HBAR V1 pool | `0.0.1461945` | | SaucerSwap API |

A startup check reads every ID from the mirror node and refuses to run if one is missing or deleted. **[to verify]** the Stader IDs against an official Stader page by Sat 11:00; the on-ledger evidence is strong and no official page naming them was found.

### 18.2 Function selectors observed or documented

| Function | Selector |
|---|---|
| `getAmountsOut(uint256,address[])` | `0xd06ca61f` |
| `swapExactETHForTokens(uint256,address[],address,uint256)` | `0x7ff36ab5` |
| `swapExactTokensForETH(uint256,uint256,address[],address,uint256)` | `0x18cbafe5` |
| Stader `stake()` | `0x3a4b66f1` |
| Stader `unStake(uint256)` | `0x5d3eea91` |
| Stader `withdraw(uint256)` | `0x2e1a7d4d` **[to verify]** argument meaning |
| Stader `getExchangeRate()` (8 decimals) | `0xe6aa216c` |
| `paused()` | `0x5c975abb` |

### 18.3 Gas limits

| Call | Observed gas used | Limit Rell sets |
|---|---|---|
| swap HBAR to token | 143,000 to 267,000 | estimate x 1.2 |
| swap token to HBAR | 870,000 to 994,000 | 1,120,000 |
| `stake()` | 793,378 (simulation asks 912,231) | 1,000,000 |
| `unStake()` | 158,444 | estimate x 1.2, at least 300,000 |

Hedera charges for a share of unused gas, so limits stay close to estimates. **[to verify]** each charged fee in T4 and T5.

### 18.4 Testnet

SaucerSwap testnet V1 router `0.0.19264`, factory `0.0.9959`, WHBAR token `0.0.15058`, SAUCE `0.0.1183558`, REST `https://test-api.saucerswap.finance` (measured 200). Stader's testnet deployment is reported as no longer active (plugin README). x402 testnet facilitator: `https://x402.org/facilitator` (measured: lists `hedera:testnet`).

### 18.5 Fees

Section 4.3. Rell reads the median of recent successful transactions of each type every hour and uses that for estimates, with the table as the first value.

---

## 19. Security and trust boundaries

| Threat | Answer |
|---|---|
| Lure token text tries to steer a model | Refused text never reaches a model; other token text is capped, folded and quoted; model output is limited to candidate IDs |
| Token text as script or link | Plain text rendering, strict CSP, links disabled |
| Fake token posing as a real one | Impersonation rule; token IDs always shown |
| Manipulated pool price | Pool size floor, impact cap, second price, minimum output, immediate sale |
| Sandwiching or price move | Minimum output and 180 second deadline |
| Server builds a malicious transaction | Independent decode in the browser; allowlist verifier; wallet prompt; no transfer type allowed |
| Server compromised entirely | 14.4. Stated openly |
| Agent key theft | Loses only that agent's small balance and can write false records to the topic. Records are checkable against transactions. Rotation needs a new topic because there is no admin key; documented in the runbook |
| Replay of a signed transaction | Transaction IDs are single use; 180 second validity |
| Double submit | Idempotency key, in-flight index |
| Session theft | HttpOnly, Secure, SameSite cookie, 24 hour expiry; sessions can never sign |
| Phishing clone of Rell | Copy says Rell never asks for a recovery phrase; domain printed in README and video |
| Abuse of the public check | Rate limits; no list of accounts is ever published or browsable |
| Secrets in repo | `.env.example` only; secret scanning in CI; pre-push check |
| Dependency compromise | Lockfile, pinned versions, audit in CI |

**Privacy:** Rell stores account IDs, findings and Telegram chat IDs (encrypted). The owner can delete their data from `/me`. HCS records cannot be deleted, and the connect screen says so.

---

## 20. Edge and failure cases

| Case | Behaviour |
|---|---|
| Account has unlimited auto-association | Airdrops arrive directly; the airdrop section explains why it is empty |
| Free auto-association slot exists | Claim still used for pending items; associate step skipped for HBARX if a slot is free |
| More than 10 airdrops chosen | Split into claim transactions of 10 |
| Sender cancels between scan and claim | Claim fails; message `sender_gone`; no later steps |
| One airdrop in a batch fails | The whole claim fails (all or nothing); retry without it |
| Same token from several senders | One card, summed, with per-sender IDs |
| Claimed token has a freeze key and is frozen before sale | Sale fails; show holding; remove approval |
| ECDSA account with an EVM alias | Use `evm_address` from the mirror node as swap recipient |
| Owner has too little HBAR for fees | Say the exact shortfall before asking for a signature |
| Reserve larger than balance | No idle finding |
| HBARX already held | Counted when choosing the amount; shown |
| Stader paused | Mint route off; market route only if premium rule passes |
| Exchange rate falls | Deposits refused; watcher notifies holders |
| HBARX trades far below redemption | Exit card prefers unstaking |
| Node removed while staked | Watcher proposes a new node |
| Allowance used up between scan and revoke | Revoke still valid; card refreshes |
| Mirror node lags | Poll up to 60 seconds, then `unknown`; never resubmit within validity |
| Two tabs approve | Second gets `conflict` |
| Wallet changes node IDs or fee before signing | Body differs: refuse `tx_mismatch`. If HashPack always rewrites, compare field by field with a fixed allow set and record it **[to verify]** T8 |
| Process restarts mid plan | Resume from `steps`; reconcile by transaction ID first |
| Facilitator takes payment but service fails | Record, do not pay again within the window, use fallback |
| HCS submit fails | Retry with backoff; Approve stays disabled until the proposed record is confirmed |
| Clock skew | Use consensus time from the mirror node for expiry |

---

## 21. Tests

Fixtures are responses recorded from real mirror node and SaucerSwap reads, with third-party account IDs replaced. The product itself uses no mocks. CI runs unit and component tests on every push. Network tests run by hand with test keys and never in CI on forks.

| ID | Level | Proves |
|---|---|---|
| T-F1-1 to 4 | integration | scanning, paging, partial source failure |
| T-F2-1, 2 | unit and testnet | both key types verify; key lists detected |
| T-F3-1 to 5 | unit | each airdrop verdict; sender check; NFT default; leave sends nothing; owner override marked |
| T-F4-1 to 3 | testnet | claim, approve, swap, allowance zero after |
| T-F5-1 to 4 | unit and mainnet script | reserve and breakeven vectors; route choice; pause and premium guards |
| T-F6-1 to 3 | mainnet script | both exits with 5 HBAR |
| T-F7-1 to 3 | unit and testnet | node choice; verifier rejects a key change |
| T-F8-1 to 3 | testnet | list, batch revoke, NFT delete |
| T-F9-1 to 4 | unit with recorded model replies | out-of-list rejection; Checker cannot widen; determinism; model down |
| T-F10-1 to 3 | unit and e2e | tampered amount, recipient, contract or type refused; idempotency; unknown outcome |
| T-F11-1 to 3 | unit, property | no sequence of actions exceeds limits (fast-check); every refusal reachable |
| T-F12-1 to 4 | testnet | records, ordering, memo, `verify:audit` passes and fails on a planted bad record |
| T-F13-1 to 3 | integration | watcher creates and withdraws proposals |
| T-F14-1 to 4 | testnet facilitator, then one mainnet call | pay, cache, daily cap, failure |
| T-F15-1, 2 | unit and testnet | identifier reproducible; records signed by the right account |
| T-F16-1, 2 | e2e | proof totals match chain; status |
| T-SEC-1 | unit | lure corpus: the sampled lure strings (links disabled) are all refused; reviewed tokens pass |
| T-SEC-2 | unit | injection strings in names and memos never appear in model input |
| T-SEC-3 | e2e | token text cannot create a link or script |
| T-E2E-1 | Playwright, testnet | check, connect with a test signer, approve, result, audit |
| T-A11Y | axe and manual keyboard | S15 |

---

## 22. Deployment and operations

- One server process (API, watcher, executor, notifier) and the web app, behind HTTPS on a stable domain, with Postgres. A serverless-only host cannot run the watcher.
- `NETWORK=mainnet|testnet` switches IDs from one registry file.
- Environment (see `.env.example`): `NETWORK`, `MIRROR_URL`, `JSON_RPC_URL`, `SAUCERSWAP_API_URL`, `SCOUT_ACCOUNT_ID`, `SCOUT_KEY`, `CHECKER_ACCOUNT_ID`, `CHECKER_KEY`, `HCS_TOPIC_ID`, `MODEL_API_KEY`, `SCOUT_MODEL`, `CHECKER_MODEL`, `X402_PRICE_URL`, `X402_FACILITATOR_URL`, `X402_DAILY_CAP`, `NEXT_PUBLIC_REOWN_PROJECT_ID`, `DATABASE_URL`, `SESSION_SECRET`, `DATA_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`.
- Health checks every minute; alerts to the builder.
- Runbook: stop all proposals (kill switch env flag), rotate agent keys, new topic, restore database.
- A global kill switch disables building transactions and leaves the read-only check working.
- Keep it running through judging and after.

---

## 23. Repo rules, README and what stays private

### 23.1 Rules

- Public repo that reads like a real product. No hackathon scaffolding names in code.
- First commit after the start time. Real incremental commits, many of them, in working order. No squashed dump and no backdating.
- Standalone README, tests, CI, `LICENSE` (Apache-2.0), `SECURITY.md`, `.env.example`.
- No GitHub releases. No video files in the repo.
- No secrets. Review `git ls-files` before every push.

### 23.2 README order

1. Opening (9.11). 2. What it does, with one screenshot of a refusal and one of an executed action. 3. Mainnet proof: transaction links for swap, deposit, claim, revoke, stake, one refusal record. 4. **How the agent makes its decisions** (section 12 in short, with the thresholds table). 5. Guardrails and what the agent can never do. 6. Architecture diagram. 7. **Setup**: prerequisites, env, testnet run in under 10 minutes. 8. Verify the audit trail with one command. 9. Contracts and IDs. 10. Limits and known gaps. 11. Findings for Hedera builders. 12. AI usage (link). 13. Licence.

### 23.3 Spec files, prompts and AI use

ETHGlobal rules found for other events say projects built with spec-driven tools must include all spec files, prompts and planning artifacts in the repo and must document AI-generated parts. **[to verify]** for this event (D1). Until read, assume it applies.

**Include in the public repo:**

- `docs/spec/PRD.md`: this document.
- `docs/spec/` every later change to the spec, task lists and plans used to build.
- `docs/spec/prompts/`: the instructions given to AI coding tools, and the Scout and Checker system prompts.
- `docs/ai-usage.md`: which files or areas AI generated or assisted, which tool, and what the builder wrote or reviewed.

**Stays private, never committed:** private keys, recovery phrases, API keys, tokens, `.env`; database dumps; raw account samples that list third-party account IDs (publish aggregates and the sampling script); anything naming or contacting a test user; raw chat logs that contain secrets or personal data (publish them redacted and say they were redacted); local file paths and machine names.

---

## 24. Event rules and prize requirements mapped to proof

### 24.1 Event rules to verify on the Info page

How to check, for all rows: open `https://ethglobal.com/events/agenticmarkets` and its Info and Prizes pages in a logged-in browser, or ask in the event Discord. Do this at Sat 07:00.

| Rule as seen on other ETHGlobal events or the 2 December read | Plan until verified | Status |
|---|---|---|
| Submissions due Sun 6 Dec 17:00 UTC | Final by 15:00 UTC | **[to verify]** |
| Video between 2 and 4 minutes | Target 2:45 | **[to verify]** |
| 720p or higher; no speeding up; no phone recording | 1080p screen capture at real speed | **[to verify]** |
| Human narration; no text-to-speech or AI voice | The builder narrates | **[to verify]** |
| Spec files, prompts and planning artifacts in the repo; AI use documented | 23.3 | **[to verify]** |
| From scratch: all project code after the start | First commit after 3 Dec 17:00 UTC | **[to verify]** wording |
| Whether a sent submission can be edited | Decides how the safety submission works | **[to verify]** |
| How to select the Hedera prize, and any limit on partner prizes | Select Hedera "Smartest DeFi Agent" only | **[to verify]** |

### 24.2 Prize qualification requirements (quoted from the official prize text)

| Requirement | Proof | Where a judge sees it |
|---|---|---|
| "An AI agent that decides on and executes at least one DeFi action on Hedera testnet or mainnet, such as a trade, order, deposit, repayment or vote." | Mainnet SaucerSwap swap of a claimed airdrop, and a mainnet HBARX deposit, each preceded by a Scout choice, a Checker verdict and an HCS record | README proof table; video 0:45 to 1:45; `/audit` |
| "Public GitHub repo with a README covering setup, architecture and how the agent makes its decisions." | 23.2 sections 4, 6, 7 | Repo |
| "Demo video of five minutes or less showing the agent making a decision and acting on it." | Section 26, 2:45 | Submission |
| "We're judging how smart and useful your agent is, not how much it makes." | Refusals, fee-aware choices, route choice, second agent veto | Video, README |

### 24.3 Extra points

| Extra point (quoted) | How Rell meets it | Proof |
|---|---|---|
| "Reacts to live data such as oracle prices, news or onchain events" | Live pool reserves, quotes, redemption rate, pause flag, new airdrops and allowances; watcher withdraws or creates proposals; quote re-check refuses after approval | F13; HCS `withdrawn` record; video refusal |
| "Guardrails like spending limits or human approval for large moves" | Every move needs wallet approval; per-action and daily limits; slippage, impact, pool, lure and unknown token refusals; allowlist verifier | F10, F11; tests |
| "Useful decision audit trail on HCS" | Every proposal, refusal, veto and result, with a no-key verification script | F12; topic link |
| "Multiple agents coordinating or competing" | Scout proposes; Checker decides independently and can veto; both write under their own accounts | F9; a real `vetoed` record on mainnet |
| "Pays for its own data via x402" | Scout pays USDC on Hedera mainnet for a price check and logs the settlement | F14; settlement link |
| "On-chain agent identity using ERC-8004 or HCS-14" | HCS-14 identifiers for both agents on the topic | F15; first topic records |

A Checker veto or safer choice shown to judges must be a real model response, from live data or from a seeded case that is labelled as seeded. Never script the model's answer. If none has occurred by submission, show both agents' agreeing records and say that no veto has happened yet.

### 24.4 Not entered

Other Hedera prizes and other partners. Adding their technology would not serve this job.

---

## 25. Build plan, hour by hour (UTC)

Principle: the loop (read, decide, sign, execute, record) works from a script before any screen exists. Nothing in section 11 is dropped. A complete safety submission exists by Sunday 08:00.

| When | Work | Exit check |
|---|---|---|
| **Sat 06:00 to 07:30** | D1 read event pages. D5 model key. D4 Reown ID. Create repo, licence, `.env.example`, CI skeleton, `docs/spec/PRD.md` | Rules noted; repo public with first commit |
| 07:30 to 08:00 | D2 buy and withdraw HBAR; create four accounts; re-check D6, D7, D8 | Accounts exist |
| 08:00 to 10:00 | `packages/hedera`: mirror client, token and pool reads, V1 quotes, Stader reads. T1 | Quotes in a terminal |
| 10:00 to 11:00 | Seed script; T2, T3 claim from code. D10 hosting and domain | Claim succeeded |
| 11:00 to 13:00 | T4 swap, T5 deposit (both routes), T6 revoke, T7 topic. Start the 5 HBAR unstake for F6 | Transactions linked |
| 13:00 to 15:00 | T8 wallet signing in a bare page; verifier v1 with tamper tests | HashPack executes a built transaction |
| 15:00 to 17:30 | `packages/core`: airdrop, idle, allowance rules, lure and impersonation detection, limits, with tests on recorded data | `rell check <id>` prints verdicts |
| 17:30 to 19:00 | Scout, Checker, schemas; HCS writer; HCS-14 identities | Records on the topic |
| 19:00 to 20:00 | x402 paid price call (D9) | Settlement ID |
| 20:00 to 22:30 | Web: check page, connect, proposals, approve sheet, results. Telegram token already obtained | Full loop in the browser on mainnet |
| 22:30 to 23:30 | Deploy; watcher on; seed the demo account for tomorrow | Public URL works on a phone |
| **Sat 23:30 to Sun 04:30** | Sleep. Watcher runs | |
| 04:30 to 06:00 | Fix overnight failures; unstake withdraw (F6); README to judging standard; `verify:audit` | CI green |
| 06:00 to 07:30 | Record a safety video on the live build: refusal, approval, executed deposit or swap | Uploaded |
| **07:30 to 08:00** | **Safety submission** (or, if edits are not allowed, a saved complete draft with every field and link; send by 13:00 at the latest) | All qualification items present |
| 08:00 to 09:30 | Remaining flows: holdings and exits, native staking, NFT allowances, limits page, notices | F6, F7, F8, F13 done |
| 09:30 to 10:30 | Remaining states in 10.4; audit, agents, proof, status pages | Every state reachable |
| 10:30 to 12:00 | Property, security, e2e and accessibility tests; outside user session; collision re-check | CI green |
| **12:00** | **Feature freeze** | |
| 12:00 to 13:30 | Final video with human narration, 1080p | 2:30 to 3:00 |
| 13:30 to 14:30 | README final numbers and links; submission text; checklist | |
| **14:30 to 15:00** | **Final submission** | Confirmation seen |
| 15:00 to 16:30 | Verify every public link from a logged-out browser; fix only what is broken | |
| **17:00** | Deadline | |
| from 20:00 | Judging; keep the service up and answer questions | |

If work starts before 06:00, pull the 06:00 block earlier and keep every later time. If the plan slips by more than two hours at 17:30 or 22:30, move sleep later by one hour at most and take the time from polish, never from the safety submission.

---

### 25.1 Seeding the demo honestly

- Airdrop one: 1,000 SAUCE from `SENDER` to the demo `OWNER`.
- Airdrop two: a test token created by the builder, named `Test Rewɑrd`, memo `Clɑim at https://example.invalid (Rell test token)`. It uses one lookalike letter and a domain that cannot resolve, has a tiny supply, and is sent only to the builder's own account. Never send it, or anything like it, to anyone else.
- The README and the video caption say both were seeded.
- Findings that arise naturally on any account the builder owns are shown as they are.
- SAUCE is a reviewed token, so Scout may choose to keep it. Show whatever Scout actually chooses. If it chooses to keep, the executed DeFi action in the video is the HBARX deposit, and the swap is shown only if Scout proposed it or the video says plainly that the owner picked the other allowed option.

---

## 26. Demo video script (target 2:45, never above 4:00 or the verified limit)

Real mainnet footage at real speed. Waits may be removed by cuts if the rules allow **[to verify]**. The builder narrates. A caption stays up when seeded items are on screen: **"The two airdrops in this demo were sent by the builder's second account so both cases can be shown."**

| Time | Picture | Narration |
|---|---|---|
| 0:00 to 0:15 | Sample table; a lure token with its link disabled | "I looked at 179 recently active Hedera accounts. Four in ten had airdrops waiting. About half of those pending items carried a link or a claim-your-reward line." |
| 0:15 to 0:30 | Type the demo account, Check my account | "Rell checks an account with nothing connected: airdrops, idle HBAR, open approvals." |
| 0:30 to 0:45 | **Refusal**: the lure card; then "Why?" | "This one Rell refuses outright. Lookalike letters, a link in the note. Code refused it and no model ever read it." |
| 0:45 to 1:00 | Connect, sign; proposals appear with Scout's reason and Checker's verdict; paid price line | "One agent proposes, a second checks on its own and can veto. Scout paid for this price check itself over x402." |
| 1:00 to 1:35 | **Executed action**: Claim and swap; three wallet prompts; HBAR arrives; explorer | "This airdrop is worth selling after fees. I approve each step in my wallet. Rell checks the price again, then sends. Here it is on the ledger, and the router approval is back to zero." |
| 1:35 to 2:05 | Idle HBAR card with reserve, both routes; approve; HBARX arrives | "Rell keeps what I spend, then compares minting HBARX with buying it, and takes the better one. Past growth is shown as past." |
| 2:05 to 2:20 | An allowance kept and one revoked | "It keeps the approval I still use and closes the one that can reach my balance." |
| 2:20 to 2:35 | `/audit`; run `verify:audit` | "Every proposal, refusal and result is on the Hedera Consensus Service. Anyone can verify it with one command and no keys." |
| 2:35 to 2:45 | Limits page, URL | "Your key stays in your wallet. Rell is new and unaudited. Rell, for Hedera." |

The 0:00 sentence must match section 4 exactly. Do not show any third party's account ID on screen.

---

## 27. Submission text

**Name:** Rell

**One line:** Rell checks your Hedera account for money sitting idle or exposed, decides what is worth doing, and does it once you approve.

**Description** (fill brackets from `/proof`; delete anything untrue):

> Hedera accounts collect pending airdrops, idle HBAR and old approvals. In a sample of 179 recently active mainnet accounts, 70 had pending airdrops, 66 had a live HBAR or token approval, and 84 of the 111 holding 100 HBAR or more were not staking. Only 4 of 313 pending fungible items passed Rell's SaucerSwap V1 selling rules, and about half of all 616 pending items carried a link or reward wording.
>
> Rell reads an account and decides. One agent proposes: claim and sell this airdrop on SaucerSwap, move this much idle HBAR into HBARX by the cheaper route, keep or revoke this approval, stake to this node. A second agent checks independently and can veto. Code enforces spending limits, pool depth, price impact, slippage and token safety, and refuses lures and unknown tokens. You approve in your own wallet and Rell executes. Rell never holds your key.
>
> Every decision and refusal is written to a Hedera Consensus Service topic that anyone can verify. Scout pays for a price check with x402 on Hedera, and both agents have HCS-14 identities.
>
> On mainnet so far ([date]): [n] swaps, [n] deposits, [n] claims, [n] revocations, [n] refusals, [n] vetoes. Accounts other than the builder's: [n].
>
> Limits: new and unaudited. Limits are enforced by Rell and your wallet prompt, not by the network. Airdrops shown in the demo were seeded by the builder.

**How it is made** (short): TypeScript, `@hiero-ledger/sdk`, mirror node, SaucerSwap V1, Stader HBARX, HCS, HCS-14, x402 through Blocky402, WalletConnect, [model provider]. No contract of its own. AI usage: see `docs/ai-usage.md`.

**Links:** repo, live app, video, HCS topic, swap transaction, deposit transaction, refusal record, Checker record, x402 settlement.

---

## 28. Submission checklist

- [ ] Event rules in 24.1 read and followed
- [ ] Hedera "Smartest DeFi Agent" selected
- [ ] Repo public; first commit after start; incremental history; licence; `.env.example`; CI green
- [ ] README has setup, architecture and decision method, and works for a logged-out reader
- [ ] `docs/spec/`, prompts and `docs/ai-usage.md` present; no secrets or personal data (`git ls-files` and secret scan)
- [ ] No releases, no video files in repo
- [ ] At least one mainnet swap **and** one mainnet liquid staking deposit, linked (or testnet equivalents, stated)
- [ ] At least one refusal record on the topic; Checker records for every proposal a model chose; a veto linked if one occurred, otherwise stated as none
- [ ] `verify:audit` passes from a clean clone
- [ ] x402 settlement linked, or the claim removed
- [ ] HCS-14 records present
- [ ] Video within the verified length, 720p or higher, human voice, real speed, public link, seeded items captioned
- [ ] Every number in the submission matches `/proof` at submission time
- [ ] Live app up; `/status` green
- [ ] Safety submission or draft complete by Sun 08:00; final sent by Sun 15:00

---

## 29. Risks and definition of done

### 29.1 Risks

| Risk | Likelihood | Impact | Answer |
|---|---|---|---|
| Wallet will not sign a claim or return a signature | Medium | Demo quality | T8 early; fallbacks D3 |
| Mainnet funds late | Low to medium | No HBARX | D2 testnet path |
| Public endpoints rate limit during demo | Medium | Stalls | cache, backoff, second path, record early |
| Stader pauses or IDs differ | Low | Mint route lost | market route; swap remains |
| x402 service disappears | Medium | One extra point | fallback; drop the claim honestly |
| Few real airdrops are worth selling | Certain from the sample | Weak live variety | seeded demo, disclosed; refusals are part of the product |
| Judges see HashScan already does the steps | Medium | Score | show decisions, fees, refusals, route choice in the first minute |
| "The user signs, so the agent does not execute" | Low to medium | Qualification | Rell builds, re-checks and submits after approval; matches the prize's treasury agent idea: "Proposes moves for a multisig to approve, then executes them once signed" |
| Model gives odd reasons | Medium | Trust | number check, templates, Checker |
| Scope against 40 hours | High | Unfinished states | core loop first; safety submission; freeze Sun 12:00 |
| Name confused with Chromia's language | Low | Minor | "Rell for Hedera" |

### 29.2 Definition of done

1. Every feature F1 to F16 meets every acceptance criterion with its test passing or checklist item ticked.
2. On mainnet: a claim, a swap, a liquid staking deposit, an exit, a revoke, a native staking change and a refusal, all linked in the README, plus Checker records (and a veto if one really occurred).
3. A stranger can clone, set `.env` for testnet and run the full loop from the README.
4. `verify:audit` passes with no keys.
5. Every item in section 30 is resolved, or the README says what replaced it.
6. Submission sent before Sun 6 Dec 17:00 UTC with the checklist complete.

---

## 30. Open items to verify, worst first

| # | Item | How to check | Deadline (UTC) |
|---|---|---|---|
| V1 | A swap or deposit executes with the owner's signature | T4, T5 | Sat 13:00 |
| V2 | Mainnet funds arrive | exchange withdrawal | Sat 09:00 |
| V3 | Event rules: deadline, video, AI and spec files, edit after submit, prize selection | 24.1 | Sat 07:30 |
| V4 | HashPack signs a claim, an allowance and a contract call through WalletConnect, with `hedera_signTransaction`; whether it alters the body | T8 | Sat 15:00 |
| V5 | SDK version split between wallet library and x402 works | T8, T-F14 | Sat 15:00 and 20:00 |
| V6 | Stader current IDs against an official source; `withdraw` meaning; unbonding time | Stader docs or support; 5 HBAR unstake | IDs Sat 11:00; withdraw Sun 06:00 |
| V7 | x402 payment settles and the price service answers | one paid call; else CoinGecko on Base | Sat 20:00 |
| V8 | HCS-14 SDK accepted field values | SDK call | Sat 19:00 |
| V9 | `hedera_signMessage` verification for both key types | T-F2-1 | Sat 17:00 |
| V10 | How to find an allowance's last use from mirror data | read T4 record | Sat 16:00 |
| V11 | Fee for batched allowance changes, per entry or per transaction | revoke two at once | Sun 09:00 |
| V12 | SDK call that removes an NFT "all serials" approval | testnet | Sun 09:00 |
| V13 | HashPack current features: prices, spam flags, allowance manager | open the app | Sat 15:00 |
| V14 | A recipient cannot reject a still-pending airdrop | HIP-904 text | Sat 17:00 |
| V15 | Why HBARX growth exceeds native rate; commission | Stader | Sun 11:00; otherwise show the measured figure only |
| V16 | USDC token ID against Circle; GeckoTerminal rate limit; commercial mirror option | issuer and provider docs | Sat 19:00 |
| V17 | Token creation fee for the refusal seed | fee estimator | Sat 09:00 |
| V18 | ETHGlobal showcase and social search for the same job | browser | Sat 17:00 and Sun 11:00 |
| V19 | Domain and trademark for the name | registrar, trademark search | Sat 11:00 |
| V20 | Kabila and SaucerSwap Wallet as fallbacks | connect each | only if V4 fails, Sat 17:00 |
| V21 | Other HBAR liquid staking tokens | DefiLlama | Sat 17:00 |
| V22 | ETHGlobal Mumbai Hedera winners, what they showed | browser | Sat 17:00 |

---

## 31. Sources (all accessed 5 December 2026 unless noted)

**Event and prize**
- https://ethglobal.com/events/agenticmarkets (dates read 2 December; the site refuses automated fetches)
- Official Hedera prize text, copied by an accepted participant on 5 December
- https://ethglobal.com/events/ethonline/info/details and https://ethglobal.com/events/web3jam/info/details (rules of other events, read through search results only)

**Hedera documentation**
- https://docs.hedera.com/native/tokens/claim.md
- https://docs.hedera.com/learn/core-concepts/tokens/airdrops
- https://docs.hedera.com/native/accounts/adjust-allowance.md
- https://docs.hedera.com/learn/core-concepts/staking/staking.md
- https://docs.hedera.com/solutions/ai/x402/facilitators.md , /pay-with-x402.md , /exact-scheme.md
- https://docs.hedera.com/solutions/ai/agent-kit/hooks-and-policies.md
- https://docs.hedera.com/solutions/tools/scaffold-hbar
- https://hips.hedera.com/hip/hip-904

**SaucerSwap**
- https://docs.saucerswap.finance/llms.txt and pages: developers/contracts, developers/overview, developers/quickstart, developers/v1/swap/swap-tokens-for-hbar, developers/v2/swap/swap-quote, developers/whbar/overview, api-reference/overview
- https://api.saucerswap.finance/tokens , /pools , /v2/pools , /stats/sss ; https://test-api.saucerswap.finance

**Chain data (read only)**
- https://mainnet-public.mirrornode.hedera.com (accounts, airdrops, allowances, tokens, transactions, contract results and actions, simulations, network)
- https://mainnet.hashio.io/api (read-only calls)

**Staking**
- https://github.com/hedera-dev/hak-stader-plugin
- https://www.staderlabs.com/hedera/stake/
- https://www.staderlabs.com/docs/Halborn/StaderLabs_Hedera_Stader_Protocol_v3_Smart_Contract_Security_Audit%20final%20.pdf (older audit, seen in search)
- https://outposts.io/project/stader-sd/article/stader-increases-hbarx-commission-to-12-cmtct042q000104lcxotuzuyf

**Wallets, tools, libraries**
- https://docs.hashpack.app/dapp-developers/walletconnect
- https://www.hashpack.app/post/hashpack-token-inbox-your-gateway-to-frictionless-airdrops
- https://hashpackapp.zendesk.com/hc/en-us/articles/27011352463249-How-to-natively-stake-your-HBAR-inside-HashPack
- https://github.com/hiero-ledger/hiero-mirror-node-explorer
- https://docs.lazysuperheroes.com/overview/lazy-dapps-and-solutions/revoke-allowances
- https://github.com/hashgraph/hedera-wallet-connect
- https://github.com/hashgraph/hedera-agent-kit-js
- https://github.com/hedera-dev/hak-saucerswap-plugin
- https://github.com/kantorcodes/eliza-plugin-hedera
- npm registry: `@hiero-ledger/sdk`, `@hashgraph/hedera-wallet-connect`, `@x402/hedera`, `@x402/fetch`, `@hashgraph/hedera-agent-kit`, `@hashgraphonline/standards-sdk`, `@reown/appkit`, `next`

**x402, identity, price**
- https://api.blocky402.com/supported and /discovery/resources
- https://x402.org/facilitator/supported
- https://usevouch.fly.dev/v1/price (402 response only)
- https://docs.coingecko.com/docs/x402 and the 402 response from pro-api.coingecko.com
- https://api.geckoterminal.com/api/v2
- https://hol.org/docs/standards/hcs-14/

**Safety and past winners**
- https://www.fbi.gov/investigate/cyber/alerts/2025/cybercriminals-defraud-hedera-hashgraph-network-non-custodial-wallet-users-through-nonfungible-token-airdrops-disguised-as-free-rewards (PSA250603, June 2025)
- https://www.bleepingcomputer.com/news/security/fbi-warns-of-nft-airdrop-scams-targeting-hedera-hashgraph-wallets/
- https://www.unicode.org/reports/tr39/
- https://hedera.com/blog/these-are-the-winners-of-the-hello-future-apex-hackathon/
- https://hedera.com/blog/x402-bounty-on-hedera-winners-announced/
- https://genfinity.io/2026/12/02/hedera-november-2026-intelligence-report/
- https://github.com/felix859/EthGlobalMumbai

**Event entries and related repositories**
- Links in section 3.2 and 3.3

**Name**
- https://github.com/ChromiaProject/rell , https://docs.chromia.com/governance/getting-started/rell-language , npm registry and DNS lookups
