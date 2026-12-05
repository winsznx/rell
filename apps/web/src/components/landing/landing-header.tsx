import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink } from "../button/button";
import { Wordmark } from "../app-shell/wordmark";
import styles from "./landing.module.css";

const LINKS = [
  { href: "#how", label: "How it works" },
  { href: "/proof", label: "Proof" },
  { href: "/audit", label: "Audit trail" },
  { href: "/limits", label: "Limits" },
];

export function LandingHeader({ appHref }: { appHref: string }): ReactNode {
  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        <Link href="/" className={styles.brand} aria-label="Rell home">
          <Wordmark />
        </Link>
        <nav aria-label="Site" className={styles.headerNav}>
          <ul className={styles.headerLinks}>
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={styles.headerLink} prefetch={false}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.headerActions}>
          <span className={styles.openApp}>
            <ButtonLink href={appHref} variant="secondary" size="compact">
              Open app
            </ButtonLink>
          </span>
          <ButtonLink href="#check" size="compact">
            Check my account
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
