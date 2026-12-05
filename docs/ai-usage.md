# AI usage

This page says where AI wrote or helped write Rell, what the builder decided and reviewed, and which models run inside the product.

## Tools

| Tool | Used for |
|---|---|
| Claude Code (Anthropic) with `claude-opus-5-5` | The coding agent for the whole build, and the model behind its subagents for the web interface, the core rules package and these docs |
| `claude-sonnet-5-5` | The Claude Code subagent that wrote the CI, secret scanning, CodeQL, Dependabot and security policy files |
| OpenAI `gpt-6-luna` | Scout, at runtime, through the Responses API with a strict JSON schema. Configurable with `SCOUT_MODEL` |
| OpenAI `gpt-6-luna` | Checker, at runtime, same settings, separate account and prompt. Configurable with `CHECKER_MODEL` |

## What AI wrote

Effectively all the code in this repository was written by Claude Code under the builder's direction. That covers:

| Area | Where | Notes |
|---|---|---|
| Rules package | `packages/core` | Airdrop, idle HBAR, allowance and staking rules, limits, lure and impersonation detection, refusal text. A subagent wrote it against the rules the builder specified |
| Transaction verifier | `packages/verify` | Allowlist and step plans |
| Hedera layer | `packages/hedera` | Mirror client, SaucerSwap reads, builders, signatures, HCS, audit verifier |
| Agents | `packages/agents` | Prompts, model client, the function that combines Scout and Checker |
| Server | `apps/server` | API, scanner, executor, watcher, audit writer, Telegram notices |
| Database | `packages/db` | Schema and migration |
| Web interface | `apps/web` | A subagent built the screens from the builder's written copy and design rules |
| Scripts | `scripts` | Feasibility scripts, ops scripts, audit verifier command |
| CI and containers | `.github`, `.githooks`, Dockerfiles | A subagent wrote the workflows and images |
| Tests | `packages/*/test`, `apps/*/test` | Written alongside the code. Property tests use fast-check |
| Docs | `README.md`, `docs/` | A documentation subagent wrote these pages from the code and the facts the builder supplied. Where a number appears, it came from a testnet transaction, a mirror node read or a measurement the builder made |

## What the builder decided and reviewed

- The product spec. What Rell does, for whom, and what it refuses to do. It is published at [docs/spec/PRD.md](spec/PRD.md), with times in UTC and two private planning items removed. See [docs/spec/prompts](spec/prompts/README.md).
- The gates. Which risky parts had to be proven on the real network before the next stage started, and the call to stop or continue after each.
- The network. Hedera testnet for every transaction, mainnet read only. This replaced an earlier plan that used real mainnet funds.
- Approvals. Which dependencies, accounts and costs were acceptable, and the decision to drop an HBARX deposit because Stader has no testnet deployment.
- Funding. The builder created and funded the testnet accounts and seeded the demo airdrops, the lure token and the allowance.
- Review. The builder read the results at each gate and made the final review before anything was published.

## What the models do at runtime

Scout and Checker are the only models in the product. Code gives each one the same JSON of facts and candidate actions and takes back a choice and a short reason. The rules around them are described in the README and in [architecture.md](architecture.md). The short version:

- A model picks from candidates code produced. It never writes an address, an amount or a transaction.
- Token text from strangers is data. Tokens that code refused are never shown to a model.
- Checker never sees Scout's choice or reason.
- A reason that contains a number not present in the facts is replaced by a code-written template.
- With no model, Rell proposes nothing for findings that need one.

The system prompts are in [spec/prompts/scout.md](spec/prompts/scout.md) and [spec/prompts/checker.md](spec/prompts/checker.md).

No model key is configured yet in the testnet deployment, so no live model proposal has been recorded on the audit topic. The topic's executed action went through the full path with the owner's own choice. Records written by a model will carry its model name in the `model` field.

## Where to look for AI-written parts

Nothing in the repo is marked file by file, because nearly everything is AI-written. If you want to check the code the models and the builder's rules depend on most, read these: `packages/verify/src/index.ts` (what can be signed), `packages/core/src/policy.ts` (how model output is applied) and `packages/agents/src/decide.ts` (how Scout and Checker are combined).
