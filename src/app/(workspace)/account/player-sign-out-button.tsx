"use client";

import { useFormStatus } from "react-dom";
import { LogOut } from "lucide-react";
import styles from "@/components/player.module.css";

export function PlayerSignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={styles.settingsSignOut} disabled={pending}>
      <LogOut size={18} aria-hidden="true" />
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
