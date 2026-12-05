import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./landing.module.css";

const LINKS = [
  { href: "/proof", label: "Proof" },
  { href: "/audit", label: "Audit trail" },
  { href: "/limits", label: "Limits" },
  { href: "/status", label: "Status" },
];

export function LandingFooter(): ReactNode {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <p>Rell is new, unaudited software. Not affiliated with Hedera, SaucerSwap or Stader.</p>
        <ul className={styles.footerLinks}>
          {LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} prefetch={false}>
                {link.label}
              </Link>
            </li>
          ))}
          <li>
            <a href="https://github.com/winsznx/rell" rel="noopener noreferrer">
              GitHub
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
