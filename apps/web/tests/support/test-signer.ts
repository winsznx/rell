import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { AuthChallenge, AuthSession } from "@rell/core";
import { signMessageLikeWallet } from "@rell/hedera";
import { parse } from "dotenv";

const ENV_PATH = join(import.meta.dirname, "../../../../.env");

type SignerKey = Parameters<typeof signMessageLikeWallet>[1];

/** The key must come from the same SDK copy @rell/hedera signs with (2.90.x), not the browser pin. */
function parseEcdsaKey(key: string): SignerKey {
  const hederaRequire = createRequire(join(import.meta.dirname, "../../node_modules/@rell/hedera/package.json"));
  const sdk: { PrivateKey: { fromStringECDSA(value: string): SignerKey } } = hederaRequire("@hiero-ledger/sdk");
  return sdk.PrivateKey.fromStringECDSA(key);
}

export interface TestSession {
  accountId: string;
  token: string;
  session: AuthSession;
}

function demoOwner(): { accountId: string; key: string } {
  const env = parse(readFileSync(ENV_PATH));
  const accountId = env["DEMO_OWNER_ACCOUNT_ID"];
  const key = env["DEMO_OWNER_KEY"];
  if (!accountId || !key) throw new Error("DEMO_OWNER_ACCOUNT_ID and DEMO_OWNER_KEY must be set in the repo .env");
  return { accountId, key };
}

function sessionToken(response: Response): string {
  const cookies = response.headers.getSetCookie();
  for (const cookie of cookies) {
    const match = /^rell_session=([^;]+)/.exec(cookie);
    if (match?.[1]) return match[1];
  }
  throw new Error("Sign-in did not return a rell_session cookie");
}

/**
 * Signs in the demo owner from the test process, the way a wallet would. The key is read and used
 * here only; the browser receives nothing but the session cookie.
 */
export async function signInAsDemoOwner(apiUrl: string): Promise<TestSession> {
  const { accountId, key } = demoOwner();
  const challengeResponse = await fetch(`${apiUrl}/api/auth/challenge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ accountId, network: "testnet" }),
  });
  if (!challengeResponse.ok) throw new Error(`Challenge failed with ${challengeResponse.status}`);
  const challenge = (await challengeResponse.json()) as AuthChallenge;

  const signatureMap = signMessageLikeWallet(challenge.message, parseEcdsaKey(key));
  const verifyResponse = await fetch(`${apiUrl}/api/auth/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ challengeId: challenge.challengeId, accountId, signatureMap, acceptedPublicTrail: true }),
  });
  if (!verifyResponse.ok) throw new Error(`Verify failed with ${verifyResponse.status}: ${await verifyResponse.text()}`);
  return { accountId, token: sessionToken(verifyResponse), session: (await verifyResponse.json()) as AuthSession };
}
