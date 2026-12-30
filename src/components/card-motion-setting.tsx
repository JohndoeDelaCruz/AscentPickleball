"use client";

import { useEffect, useState } from "react";
import { motionPaused, pauseMotion } from "./card-motion";
import styles from "./card-particles.module.css";

export function CardMotionSetting() {
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    const sync = () => setChecked(motionPaused());
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return (
    <label className={styles.setting}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => {
          pauseMotion(e.target.checked);
          setChecked(e.target.checked);
        }}
      />
      Pause card animations on this device
    </label>
  );
}
