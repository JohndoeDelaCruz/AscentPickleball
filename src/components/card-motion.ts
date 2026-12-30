import { createRenderer, type CardMessage } from "@/lib/card-renderer";
import type { ParticleStyle } from "@/lib/card-particles";

const key = "ascent:pause-card-motion";
const visible = new Map<number, () => void>();
let worker: Worker | undefined;
const fallback = createRenderer();
let useFallback = false;
let nextId = 0;
let preference: MediaQueryList | undefined;
let paused = false;

function send(message: CardMessage, transfer: Transferable[] = []) {
  if (worker) worker.postMessage(message, transfer);
  else fallback(message);
}
function stopped() {
  return paused || document.hidden || !!preference?.matches;
}
function schedule() {
  send({ type: "pause", value: stopped() });
}

export function motionPaused() {
  try {
    paused = localStorage.getItem(key) === "1";
  } catch {
    /* Keep the in-memory preference. */
  }
  schedule();
  return paused;
}
export function pauseMotion(value: boolean) {
  paused = value;
  try {
    localStorage.setItem(key, paused ? "1" : "0");
  } catch {
    /* Keep the preference for this tab. */
  }
  schedule();
}

function connect() {
  preference = matchMedia("(prefers-reduced-motion: reduce)");
  preference.addEventListener("change", schedule);
  document.addEventListener("visibilitychange", schedule);
  window.addEventListener("storage", motionPaused);
  if (
    !useFallback &&
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    "transferControlToOffscreen" in HTMLCanvasElement.prototype
  ) {
    try {
      worker = new Worker(new URL("./card-motion.worker.ts", import.meta.url));
      worker.onerror = () => {
        useFallback = true;
        worker?.terminate();
        worker = undefined;
        for (const mount of visible.values()) mount();
        schedule();
      };
    } catch {
      useFallback = true;
    }
  }
  motionPaused();
}

export function attach(layer: HTMLSpanElement, variant: ParticleStyle) {
  const host = layer.parentElement;
  if (!host) return;
  const id = ++nextId;
  if (!visible.size) connect();
  const resize = new ResizeObserver(([entry]) => {
    if (!entry || !visible.has(id)) return;
    const { width: w, height: h } = entry.contentRect;
    send({ type: "size", id, w, h, density: Math.min(devicePixelRatio, 2, Math.sqrt(540000 / (w * h))) });
  });
  // A canvas can only be transferred once. Recreate it on re-entry or worker failure.
  function mount() {
    const canvas = document.createElement("canvas");
    canvas.dataset.particles = variant;
    layer.replaceChildren(canvas);
    if (worker) {
      const offscreen = canvas.transferControlToOffscreen();
      send({ type: "mount", id, variant, canvas: offscreen }, [offscreen]);
    } else send({ type: "mount", id, variant, canvas });
    resize.disconnect();
    resize.observe(layer);
  }
  visible.set(id, mount);
  mount();
  function point(event: PointerEvent) {
    if (stopped()) return;
    const box = layer.getBoundingClientRect();
    send({ type: "point", id, point: { x: event.clientX - box.left, y: event.clientY - box.top } });
  }
  const reset = () => send({ type: "point", id, point: null });
  const events = new AbortController();
  const options = { passive: true, signal: events.signal };
  for (const name of ["pointerenter", "pointermove", "pointerdown"] as const)
    host.addEventListener(name, point, options);
  for (const name of ["pointerleave", "pointercancel", "pointerup"])
    host.addEventListener(name, reset, options);
  return () => {
    events.abort();
    resize.disconnect();
    send({ type: "remove", id });
    layer.replaceChildren();
    visible.delete(id);
    if (!visible.size) {
      preference?.removeEventListener("change", schedule);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("storage", motionPaused);
      worker?.terminate();
      worker = undefined;
    }
  };
}
