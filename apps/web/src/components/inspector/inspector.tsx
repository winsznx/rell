"use client";

import { useEffect, useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import type { FindingView } from "@/lib/finding-view";
import { Tag } from "../tag/tag";
import styles from "./inspector.module.css";

interface InspectorProps {
  id: string;
  view: FindingView | null;
  onClose: () => void;
}

export function Inspector({ id, view, onClose }: InspectorProps): ReactNode {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const viewId = view?.id ?? null;

  useEffect(() => {
    if (viewId !== null) headingRef.current?.focus();
  }, [viewId]);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>): void {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
  }

  return (
    <>
      <button type="button" className={styles.scrim} data-open={view !== null} tabIndex={-1} aria-hidden="true" onClick={onClose} />
      <aside id={id} className={styles.panel} data-open={view !== null} aria-label="Why" hidden={view === null} onKeyDown={handleKeyDown}>
        {view === null ? null : (
          <div className={styles.inner}>
            <header className={styles.header}>
              <div className={styles.headingRow}>
                <h2 ref={headingRef} tabIndex={-1} className={styles.heading}>
                  {view.title}
                </h2>
                <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
                  <span aria-hidden="true" className={styles.closeGlyph} />
                </button>
              </div>
              <Tag kind={view.verdict} />
            </header>

            <section className={styles.block}>
              <h3 className={styles.label}>Reason</h3>
              <p className={styles.reason}>{view.reason}</p>
            </section>

            {view.numbers.length > 0 || view.rateLine ? (
              <section className={styles.block}>
                <h3 className={styles.label}>Numbers</h3>
                <dl className={styles.numbers}>
                  {view.numbers.map((row) => (
                    <div key={`${row.label}-${row.source}`} className={styles.number}>
                      <dt className={styles.numberLabel}>
                        {row.label}
                        {row.mainnetReading ? <span className={styles.mainnet}>Mainnet reading</span> : null}
                      </dt>
                      <dd className={`${styles.numberValue} mono tabular`}>{row.value}</dd>
                      <dd className={styles.numberSource}>
                        {row.source}, read {row.readAt}
                      </dd>
                    </div>
                  ))}
                </dl>
                {view.rateLine ? (
                  <p className={styles.rateLine}>
                    <span className={styles.mainnet}>Mainnet reading</span> {view.rateLine}
                  </p>
                ) : null}
              </section>
            ) : null}

            {view.token ? (
              <section className={styles.block}>
                <h3 className={styles.label}>Token</h3>
                <dl className={styles.numbers}>
                  <div className={styles.number}>
                    <dt className={styles.numberLabel}>{view.token.name}</dt>
                    <dd className={`${styles.numberValue} mono`}>{view.token.tokenId}</dd>
                    <dd className={styles.numberSource}>Symbol {view.token.symbol}</dd>
                  </div>
                  {view.token.memo ? (
                    <div className={styles.number}>
                      <dt className={styles.numberLabel}>Memo</dt>
                      <dd className={styles.memo}>{view.token.memo}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>
            ) : null}

            {view.risk.length > 0 ? (
              <section className={styles.block}>
                <h3 className={styles.label}>Risk</h3>
                <ul className={styles.risk}>
                  {view.risk.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className={styles.block}>
              <h3 className={styles.label}>Route</h3>
              {view.route.length === 0 ? (
                <p className={styles.reason}>{view.routeEmpty}</p>
              ) : (
                <ol className={styles.routes}>
                  {view.route.map((option) => (
                    <li key={option.label} className={styles.route}>
                      <div className={styles.routeHead}>
                        <span className={styles.routeLabel}>{option.label}</span>
                        {option.fee ? <span className={`${styles.routeFee} tabular`}>{option.fee}</span> : null}
                      </div>
                      {option.steps.length > 0 ? (
                        <ol className={styles.steps}>
                          {option.steps.map((step, index) => (
                            <li key={step}>
                              <span className="tabular">{index + 1}</span> {step}
                            </li>
                          ))}
                        </ol>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}
      </aside>
    </>
  );
}
