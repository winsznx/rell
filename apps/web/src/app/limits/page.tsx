import type { Metadata } from "next";
import type { ReactNode } from "react";
import { PublicFrame } from "@/components/public-frame/public-frame";
import { Screen } from "@/components/screen/screen";
import styles from "./limits.module.css";

export const metadata: Metadata = { title: "What Rell can and can't do · Rell" };

const NEVER = [
  "Sign for you, or ask for your key or recovery phrase.",
  "Move HBAR, tokens or NFTs to anyone. Transfers are not allowed at all.",
  "Give an allowance to anyone except the SaucerSwap router, for the exact amount of a sale in the same plan.",
  "Call any contract other than the SaucerSwap router's two swap functions.",
  "Send a swap's proceeds anywhere but your own account.",
  "Change your keys, memo or anything on your account except the staking node.",
  "Go over your per action or per day limit.",
];

const SIGNING = [
  "Rell's server builds the transaction with you as the payer and a 180 second window.",
  "Your browser decodes it on its own and compares it with the card you saw. If anything differs, Rell refuses.",
  "Your wallet signs. Rell checks the signature covers the same transaction, checks price and limits again, then sends it.",
  "If your wallet can only sign and send in one step, it sends the transaction itself. Rell can't re-check after you sign, and the screen says so.",
];

const CANNOT = [
  "Promise a token keeps its price between approval and sending. It only refuses to accept less than the minimum you saw.",
  "Protect you from a flaw in SaucerSwap's contracts.",
  "Get back money already taken.",
  "Make Hedera enforce your limits. Rell's code and your wallet prompt do that.",
];

const THREATS: [string, string][] = [
  ["Token names that try to trick you or the agents", "Token text is shown as plain text, never as a link. Refused tokens never reach a model."],
  ["A fake token posing as a real one", "Rell compares names with reviewed tokens and always shows the token ID."],
  ["A pool price pushed around", "Minimum pool size, a cap on price move, a second price source and a minimum output."],
  ["The price moving before your transaction lands", "A minimum output and a 180 second deadline."],
  ["Rell's server building a harmful transaction", "Your browser checks it against an allow list, and your wallet shows it before you sign."],
  ["An agent key stolen", "It can spend only that agent's small balance and write false records, which can be checked against Hedera."],
  ["A signed transaction replayed or sent twice", "Transaction IDs work once, and Rell keeps one step in flight per account."],
  ["Someone taking your Rell session", "Sessions last 24 hours and can never sign anything."],
];

export default function LimitsInfoPage(): ReactNode {
  return (
    <PublicFrame>
      <Screen title="What Rell can and can't do" network="testnet" readOnly={false} lead="Every transaction in this build runs on Hedera testnet. Mainnet accounts can be read, never signed.">
        <section className={styles.section} aria-labelledby="never">
          <h2 id="never" className={styles.h2}>
            What Rell never does on your account
          </h2>
          <ul className={styles.list}>
            {NEVER.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="signing">
          <h2 id="signing" className={styles.h2}>
            How signing works
          </h2>
          <ol className={styles.steps}>
            {SIGNING.map((line, index) => (
              <li key={line}>
                <span className={`${styles.number} tabular`}>{index + 1}</span>
                <span>{line}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.section} aria-labelledby="compromised">
          <h2 id="compromised" className={styles.h2}>
            If Rell&apos;s server were taken over
          </h2>
          <p className={styles.body}>
            It could show you a false card and ask for a signature. It could not move anything unless your wallet shows the transaction and you approve it. Your
            wallet prompt is the last check, so read it.
          </p>
        </section>

        <section className={styles.section} aria-labelledby="cannot">
          <h2 id="cannot" className={styles.h2}>
            What Rell cannot do
          </h2>
          <ul className={styles.list}>
            {CANNOT.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section className={styles.section} aria-labelledby="threats">
          <h2 id="threats" className={styles.h2}>
            Risks and what Rell does about them
          </h2>
          <dl className={styles.threats}>
            {THREATS.map(([threat, answer]) => (
              <div key={threat} className={styles.threat}>
                <dt>{threat}</dt>
                <dd>{answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.section} aria-labelledby="privacy">
          <h2 id="privacy" className={styles.h2}>
            Your data
          </h2>
          <p className={styles.body}>
            Rell stores account IDs, findings and decisions. You can delete your data from the app. Records written to the public Hedera topic can&apos;t be deleted.
            Rell is new, unaudited software. Start with small amounts.
          </p>
        </section>
      </Screen>
    </PublicFrame>
  );
}
