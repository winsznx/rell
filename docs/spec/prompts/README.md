# Prompts and AI coding instructions

This folder holds two kinds of prompts.

## Runtime prompts

These run inside Rell on every scan that needs a model.

| File | Agent | Default model |
|---|---|---|
| [scout.md](scout.md) | Scout, proposes one candidate per finding | `claude-opus-5-5` |
| [checker.md](checker.md) | Checker, picks its own candidate or vetoes, without seeing Scout's choice | `claude-sonnet-5-5` |

Both files are copied verbatim from `packages/agents/src/prompts.ts`. The source file is the one the server loads, so if the two ever differ, the source file wins and this folder is out of date. Models are set with `SCOUT_MODEL` and `CHECKER_MODEL`.

## How Rell was built

Rell was built with Claude Code (Anthropic) as the coding agent. The builder directed it through a private product spec and reviewed the results at each gate. The agent wrote the code, tests, CI and docs. The builder decided what to build, which network to use, what to approve and when to stop.

The product spec is held back for now. It contains planning notes and sample data the builder wants to review before publishing. A redacted version will be added to this folder. Until then, the list below describes the kinds of instructions the coding agent worked under, so a reader can see how the build was steered.

## Kinds of instructions given to the coding agent

- Feasibility first. Prove the risky parts on the real network before building anything around them. The first work was a set of scripts that quote, claim, approve, swap and revoke on Hedera testnet, and the build only continued once they passed.
- Testnet only. Every transaction runs on Hedera testnet. Mainnet is read only in this build, so a mainnet finding never offers a button that signs.
- Exact copy. Refusal messages, empty states and button labels are fixed strings written by code. A model never writes interface text that a person relies on to decide.
- No invented data. Every number on screen carries a source and a time. A missing source shows as missing. Placeholders stay visible until a real value exists.
- Verification before claims. A feature counts as done when a test or a live testnet transaction shows it working. Documentation states what was run and what was not.
- Code decides, models explain. Code reads the chain, computes amounts and enforces limits. A model only picks among options code already allowed.
- Small, honest commits. Work lands as incremental commits in working order.

## What is not in this folder

The agent's chat logs are not published. They contain local paths and account material that the builder has not reviewed. If a redacted version is added, it will say so here.
