# Security

Rell is new software and has not been audited. Every transaction in this build runs on Hedera testnet, and mainnet is read only. To report a vulnerability, follow [SECURITY.md](../SECURITY.md).

## Keys

| Key | Held by | What it can do |
|---|---|---|
| Owner account key | The owner's wallet or signer only | Everything on the owner's account |
| Scout account key | The Rell server, from its environment | Spend Scout's own HBAR, which pays for HCS messages |
| Checker account key | The Rell server, in a separate variable | Spend Checker's own HBAR, which pays for HCS messages |
| Demo and builder test keys | The builder's local `.env`, used by scripts only | Testnet accounts with small balances |

Rell never asks for an owner's key or recovery phrase, in the app, the server or any message. Rell asks the owner for no allowance to any Rell account. Agent accounts are ECDSA accounts and should hold only a small balance.

Sessions are a random token, stored hashed, in an HttpOnly cookie with `SameSite=Lax`, valid for 24 hours. The cookie is `Secure` unless `COOKIE_INSECURE=1` is set for plain-http local work. A session can read and propose. It can never sign. Every transaction needs a fresh signature from the owner's key on that exact transaction.

Proving ownership is a signed message (HIP-820 prefix) checked against the account's key on the mirror node. Accounts whose key is a key list, a threshold or anything other than one ED25519 or ECDSA key are look-only. Rell can read them and cannot act.

## Signing model

1. The server builds and freezes the transaction with the owner as payer, memo `rell:<decisionId>` and a validity of at most 180 seconds.
2. The server runs `verifyTransaction` on its own bytes. If its own transaction fails the check, it throws and nothing is handed out.
3. The signer receives the bytes and returns a signature map.
4. The server attaches the signature, runs `verifyTransaction` on the signed bytes, then checks the guards again and submits. A transaction ID is single use, and a step that was already handled is refused.
5. The server reads the result from the mirror node.

Between signature and submission Rell holds a signed transaction. It can submit it or drop it. It cannot change it, and it expires within 180 seconds. The server uses a single node account for owner transactions (`NODE_ACCOUNT_ID`, default `0.0.3`).

The browser app connects to a Hedera testnet wallet and checks transaction bytes with the shared verifier before asking the wallet to sign. The owner must still inspect the wallet prompt. The test signer (`scripts/ops/drive.ts`) is used for reproducible testnet runs; the agent-decided claim and swap sequence used that path. A live HashPack revoke has also been completed through the browser app.

## What the agent can never do on the owner's account

`packages/verify/src/index.ts` is the only place that decides whether a transaction passes. It has its own tests. Anything not explicitly allowed is refused.

| Rule | Where it is enforced |
|---|---|
| Payer is the owner, memo is `rell:<decisionId>`, validity at most 180 seconds | `checkCommon` |
| Only these types pass: token claim airdrop, token associate, allowance approve, allowance delete, contract call, account update | The step kinds in `verifyTransaction`. Any other type fails the type check |
| No transfer of HBAR, tokens or NFTs. No transfer type is allowed | No step kind accepts one |
| A token allowance goes only to the SaucerSwap V1 router, for exactly the amount on the card, owned by the owner, for the card's token | `verifyApprove`, with the allowed-spender list fixed in `verifyContext` |
| No HBAR allowance and no NFT approval can be created | `verifyApprove` |
| A revoke can only set HBAR or token allowances to zero, or remove an all-serials NFT approval, up to 20 entries, and must match the card exactly | `verifyRevoke` |
| A claim has 1 to 10 distinct pending airdrop IDs, all with the owner as receiver, matching the card | `verifyClaim` |
| The only contract that may be called is the router, with no HBAR attached, and only `swapExactTokensForETH` with the card's amount in, minimum out and path, a recipient equal to the owner, and a deadline inside the validity window | `verifySwap` |
| An account update may set only the staking node. Key, memo, auto-renew, expiration, auto associations, alias key, staked account, hooks and decline-rewards must be absent | `verifyStake` |
| Amount at or under the per-action and 24-hour limits | `checkLimits` in `packages/core`, run before build and again before submit |

Token text and the model's output never reach the transaction. The plan comes from `planFor`, which uses only the candidate's code-written parameters and fixed contract IDs from `NETWORK_IDS`.

## What a compromised Rell server could do

It could show a false card and ask for a signature, or skip the checks the server runs. It cannot move anything without the owner's signer showing a transaction and the owner approving it. The wallet prompt is the last line of defence, and the approve sheet tells the owner to read it. It could also write false records to the topic using the agent keys. Those records are checkable against the ledger, which is what `pnpm verify:audit` does.

## Threats and answers

| Threat | Answer |
|---|---|
| Token text tries to steer a model | Refused tokens never reach a model. Other token text is folded, capped at 32 characters and quoted as data. Model output is limited to candidate IDs |
| Lure tokens with links or reward wording | Lure rules refuse a token whose folded name, symbol or memo has a URL shape, a lure word (`claim`, `reward`, `voucher`, `airdrop at`, `visit`, `whitelist`, `incentive`) or mixed scripts inside one word. Reviewed tokens skip the word rule only |
| Fake token posing as a real one | If the folded symbol or name equals a protected one (`HBAR`, `WHBAR`, `SAUCE`, `USDC`, `HBARX`, or a reviewed token) and the token ID differs, refuse |
| Token text as script or link | Token text is plain text, `://` is shown as `[:]//`, and the web app sets a strict Content Security Policy |
| Manipulated pool price | Pool size floor, impact cap, minimum output, a fresh quote at approval and again before submit, sale in the same plan as the claim |
| Price moves between approval and submit | The signed minimum output and the 180 second window. A fresh quote below the minimum refuses with `slippage` |
| Server builds a malicious transaction | Allowlist verifier before and after signing. No transfer type exists on the allowlist |
| Replay or double submit | Single-use transaction IDs, 180 second validity, an idempotency key per step, one in-flight step per owner |
| Agent key theft | Loses only that agent's small balance and allows false records. The topic has no admin key, so rotating keys needs a new topic. See the runbook |
| Session theft | HttpOnly, SameSite cookie, 24 hour expiry. Sessions can never sign |
| Phishing clone of Rell | The copy says Rell never asks for a recovery phrase. The real domain is printed in the README and the video |
| Abuse of the public check | Rate limit of 20 checks per minute per client address. No list of checked accounts is published |
| Secrets in the repo | `.env.example` holds names only. Secret scanning runs in CI (`secrets.yml`) and a pre-push hook is in `.githooks` |

## Privacy

Rell stores account IDs, findings and, if the owner links Telegram, the chat ID encrypted with `DATA_KEY` (AES-256-GCM). HCS records carry a salted hash of the owner's account, not the account ID. The owner can delete their data with `DELETE /api/me`. HCS records cannot be deleted. Signing in requires the owner to accept that Rell writes its decisions to a public Hedera topic.

## What Rell does not protect against

- A token that keeps an innocent name, has a real pool seeded to look deep, and pulls liquidity later. The pool floor, immediate sale and minimum output limit the damage to the claim and approve fees, or to a sale at no less than the shown minimum.
- A flaw in SaucerSwap's contracts.
- Money already taken. Rell cannot recover it.
- The daily limit is enforced by Rell's code, not the network. A different tool signing for the same owner is outside it.
