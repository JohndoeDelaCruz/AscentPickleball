"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { WorkspaceTabs } from "./workspace-tabs";
import styles from "./player-session.module.css";

export function PlayerSessionViews<T extends string>({ id, label, initialView, views }: {
  id: string;
  label: string;
  initialView: T;
  views: readonly { id: T; label: string; content: ReactNode }[];
}) {
  const [selected, setSelected] = useState(initialView);
  const selectedIndex = views.findIndex(({ id }) => id === selected);
  return (
    <>
      <div className={styles.views} style={{
        "--view-count": views.length, "--view-index": selectedIndex,
      } as CSSProperties}>
        <WorkspaceTabs id={id} label={label} items={views} value={selected} onChange={setSelected} />
      </div>
      {views.map(({ id: view, content }) => (
        <div key={view} className={styles.viewPanel} role="tabpanel" tabIndex={0}
          id={`${id}-panel-${view}`} aria-labelledby={`${id}-tab-${view}`} hidden={view !== selected}>
          {content}
        </div>
      ))}
    </>
  );
}
