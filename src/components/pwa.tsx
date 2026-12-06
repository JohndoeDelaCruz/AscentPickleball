"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Smartphone } from "lucide-react";
import styles from "./player.module.css";

type InstallPrompt = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };
const PwaContext = createContext({ installed: false, prompt: null as InstallPrompt | null, clearPrompt: () => {} });

export function PwaProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    setInstalled(standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    const offerInstall = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const finishInstall = () => {
      setPrompt(null);
      setInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", offerInstall);
    window.addEventListener("appinstalled", finishInstall);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/player-sw.js", { updateViaCache: "none" }).catch(() => {});
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", offerInstall);
      window.removeEventListener("appinstalled", finishInstall);
    };
  }, []);

  return <PwaContext.Provider value={{ installed, prompt, clearPrompt: () => setPrompt(null) }}>{children}</PwaContext.Provider>;
}

export function PwaInstall() {
  const { installed, prompt, clearPrompt } = useContext(PwaContext);
  if (installed) return null;

  return (
    <details className={styles.install}>
      <summary><Smartphone size={17} aria-hidden="true" /> Install Ascent</summary>
      {prompt ? (
        <button type="button" className="button button-dark button-small" onClick={async () => {
          try { await prompt.prompt(); } catch { /* The instructions cover browsers where the prompt fails. */ }
          finally { clearPrompt(); }
        }}>Install app</button>
      ) : (
        <>
          <p><strong>iPhone</strong> · In Safari, open Share, tap Add to Home Screen, then enable Open as Web App.</p>
          <p><strong>Android</strong> · Open Chrome’s menu and choose the install option.</p>
        </>
      )}
    </details>
  );
}
