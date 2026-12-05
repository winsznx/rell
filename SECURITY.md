# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub private vulnerability reporting: open the Security tab of https://github.com/winsznx/rell and choose "Report a vulnerability". Don't open a public issue or pull request for a security problem.

Include what you found, the steps to reproduce it, and the commit or deployment you tested. You can expect an acknowledgement within a few days.

## Scope

In scope: the Rell web app (`apps/web`), the server (`apps/server`), the shared packages under `packages/`, and the scripts in `scripts/`.

Out of scope: vulnerabilities in Hedera, SaucerSwap or Stader themselves. Report those to their maintainers. Issues in how Rell integrates with them are in scope.

## Status

Rell is new software and has not been audited. Use it at your own risk and don't commit funds you can't afford to lose.

Rell never asks for your recovery phrase or private key, in the app, in the server, or in any message. If something claiming to be Rell asks for either, it is not Rell.
