import { API_BASE_URL } from "./api";

const MIRROR_NODES = ["https://testnet.mirrornode.hedera.com", "https://mainnet-public.mirrornode.hedera.com"];

const WALLET_RELAYS = [
  "wss://relay.walletconnect.com",
  "wss://relay.walletconnect.org",
  "https://*.walletconnect.com",
  "https://*.walletconnect.org",
  "https://*.reown.com",
];

/** PRD 13.5. Built per request so every response carries a fresh script nonce. */
export function contentSecurityPolicy(nonce: string, isDev: boolean): string {
  const apiOrigins = API_BASE_URL ? [new URL(API_BASE_URL).origin] : [];
  const connect = ["'self'", ...apiOrigins, ...MIRROR_NODES, ...WALLET_RELAYS, ...(isDev ? ["ws://localhost:*"] : [])];
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: https://*.walletconnect.com https://*.walletconnect.org",
    "frame-src https://verify.walletconnect.com https://verify.walletconnect.org",
    "font-src 'self'",
    `connect-src ${connect.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (apiOrigin.startsWith("https:")) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
