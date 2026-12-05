# Demo video script (draft)

Target length 2:30 to 3:00. The event requires 2 to 4 minutes, at least 720p, with audio and no music. The builder narrates in their own voice, at real speed, and cuts waits only if the rules allow it.

Everything on screen is Hedera testnet. Show the network badge in every shot where a transaction appears and say "testnet" out loud each time a transaction is shown. Keep this caption up for the whole time seeded items are on screen:

> The airdrops, the lure token and the allowance in this demo were created by the builder's own testnet accounts so each case can be shown.

Do not show any account ID that is not the builder's own testnet accounts. The demo owner `0.0.11744099` is fine. When checking a mainnet account for the read-only shot, use the builder's own mainnet account or crop the ID out.

Before recording, replace every `[...]` with a value read from the live app, and confirm each sentence is still true. If the HashPack signing path is not working, record the signing shot with the test signer and say so in the narration. If a model key is not set, the proposal shot shows the held state. Say that too, and drop the sentence about Scout's reason.

| Time | Picture | Narration |
|---|---|---|
| 0:00 to 0:15 | The landing hero. Then the sample numbers from `/proof`: `[fill from /proof]` | "Hedera accounts pile up pending airdrops, idle HBAR and old approvals. I looked at `[fill from /proof: sample size]` recently active accounts and `[fill from /proof]` of them had airdrops waiting. Many carried a link or a claim-your-reward line." |
| 0:15 to 0:30 | Type the demo owner's testnet account ID. Press Check. The check takes about 6 seconds. Show the network badge reading testnet | "Rell checks an account with nothing connected. Airdrops, idle HBAR and open approvals. This is a testnet account, and everything I do from here is on testnet." |
| 0:30 to 0:50 | The lure card. Press "Show me why" | "This one Rell refuses outright. The name has a link in it. Code refused it and no model ever read it. Nothing moved." |
| 0:50 to 1:05 | Sign in, or the test signer. Proposals appear with Scout's reason and Checker's verdict | "One agent proposes. A second agent forms its own view without seeing the first one's answer, and it can veto. Scout picked this, Checker `[fill: agreed or picked safer or vetoed]`." |
| 1:05 to 1:40 | The claim and swap card. Three steps. Approve each. Open the swap on HashScan, testnet. Show the router allowance at zero | "This airdrop is worth selling after fees. I approve each step. Rell checks the price again before it sends, and refuses anything under the minimum it showed me. Here is the swap on the ledger, on testnet. The router approval is back to zero." |
| 1:40 to 2:05 | The idle HBAR card. Reserve, idle amount. The staking result | "Rell keeps what I spend, a reserve, and treats the rest as idle. On testnet every node is at its stake limit, so staking more would earn nothing. Rell says that and proposes no change. It does not make up an action to look busy. The HBARX comparison here is a labelled mainnet reading, because Stader has no testnet deployment." |
| 2:05 to 2:20 | An allowance. Revoke. Show the result and HashScan | "This approval can reach my balance and I never use it. I revoke it. That revoke went through Rell on testnet, and you can see the memo carries the decision ID." |
| 2:20 to 2:40 | The audit page, or a terminal. Run `pnpm verify:audit --topic 0.0.11744440`. Show PASS | "Every proposal, refusal and result is written to a Hedera Consensus Service topic. Anyone can verify it with one command and no keys. Here it passes, and it notes two repeated approval records from a bug I have since fixed." |
| 2:40 to 2:55 | The limits page or the README, with the URL on screen | "Your key stays with you. Rell has no mainnet transactions in this build, it is new, and it has not been audited. It is Rell, for Hedera." |

## Notes for the recording

- Do not say or show an HBARX deposit. There is none in this build.
- Do not say Scout paid for data with x402. Nothing in this build pays for data.
- Say "testnet" every time a transaction is on screen.
- If HCS records written by a model are not on the topic, do not say they are.
- Keep the narration at the pace of speech, with no music under it.
- Check the length after the edit. Anything over 4:00 fails the upload.

## Shot checklist

- [ ] Landing hero
- [ ] Sample numbers with `[fill from /proof]` replaced
- [ ] Check of the demo owner on testnet, network badge visible
- [ ] Lure refusal and "Show me why"
- [ ] Proposals with Scout's reason and Checker's verdict, or the held state
- [ ] Claim and swap with HashScan, testnet
- [ ] Idle HBAR card with the honest staking result
- [ ] Allowance revoke with HashScan, testnet
- [ ] `pnpm verify:audit` PASS
- [ ] Closing line with the live URL, `[fill after deploy]`
- [ ] Seeded-items caption present whenever seeded items are visible
