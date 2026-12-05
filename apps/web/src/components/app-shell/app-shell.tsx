"use client";

import type { Network } from "@rell/core";
import Link from "next/link";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { checkHref } from "@/lib/account-id";
import { CheckForm } from "../check-form/check-form";
import { Wordmark } from "./wordmark";
import styles from "./app-shell.module.css";

export type ShellSection = "findings" | "holdings" | "activity" | "limits";

interface AppShellProps {
  accountId: string | null;
  network: Network;
  active: ShellSection;
  findingsHref?: string;
  children: ReactNode;
}

interface NavItem {
  section: ShellSection;
  label: string;
  href: string;
}

function navItems(accountId: string | null, network: Network, findingsHref: string | undefined): NavItem[] {
  return [
    { section: "findings", label: "Findings", href: findingsHref ?? (accountId === null ? "/me" : checkHref(accountId, network)) },
    { section: "holdings", label: "Holdings", href: "/me/holdings" },
    { section: "activity", label: "Activity", href: "/me/activity" },
    { section: "limits", label: "Limits", href: "/me/limits" },
  ];
}

function AccountSwitcher({ accountId, network }: { accountId: string | null; network: Network }): ReactNode {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.switcher}>
      <button type="button" className={styles.switcherButton} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className={styles.switcherLabel}>Account</span>
        <span className={`${styles.switcherId} mono`}>{accountId ?? "None checked"}</span>
        <span className={styles.chevron} data-open={open} aria-hidden="true" />
      </button>
      {open ? (
        <div className={styles.switcherPanel}>
          <CheckForm network={network} label="Check another account" />
        </div>
      ) : null}
    </div>
  );
}

function RailNav({ items, active }: { items: NavItem[]; active: ShellSection }): ReactNode {
  return (
    <nav aria-label="App">
      <ul className={styles.nav}>
        {items.map((item) => (
          <li key={item.section}>
            <Link
              href={item.href}
              className={styles.navLink}
              aria-current={item.section === active ? "page" : undefined}
              prefetch={false}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function AppShell({ accountId, network, active, findingsHref, children }: AppShellProps): ReactNode {
  const drawerRef = useRef<HTMLDialogElement>(null);
  const items = navItems(accountId, network, findingsHref);
  const bottomItems = items.filter((item) => item.section !== "limits");

  function openDrawer(): void {
    drawerRef.current?.showModal();
  }

  function closeDrawer(): void {
    drawerRef.current?.close();
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.rail}>
        <Link href="/" className={styles.brand} prefetch={false}>
          <Wordmark />
        </Link>
        <AccountSwitcher accountId={accountId} network={network} />
        <RailNav items={items} active={active} />
      </aside>

      <header className={styles.topbar}>
        <Link href="/" className={styles.brand} prefetch={false}>
          <Wordmark />
        </Link>
        <button type="button" className={styles.menuButton} onClick={openDrawer}>
          Menu
        </button>
      </header>

      <dialog ref={drawerRef} className={styles.drawer} aria-label="Menu">
        <div className={styles.drawerHead}>
          <Wordmark />
          <button type="button" className={styles.menuButton} onClick={closeDrawer}>
            Close
          </button>
        </div>
        <AccountSwitcher accountId={accountId} network={network} />
        <RailNav items={items} active={active} />
      </dialog>

      <main className={styles.main}>{children}</main>

      <nav className={styles.bottombar} aria-label="App">
        <ul className={styles.bottomList}>
          {bottomItems.map((item) => (
            <li key={item.section}>
              <Link
                href={item.href}
                className={styles.bottomLink}
                aria-current={item.section === active ? "page" : undefined}
                prefetch={false}
              >
                {item.label}
              </Link>
            </li>
          ))}
          <li>
            <button type="button" className={styles.bottomLink} onClick={openDrawer} aria-current={active === "limits" ? "page" : undefined}>
              More
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
