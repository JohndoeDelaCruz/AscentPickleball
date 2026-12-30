import { particleField, type ParticleStyle } from "./card-particles";

export type CardMessage =
  | { type: "mount"; id: number; canvas: OffscreenCanvas | HTMLCanvasElement; variant: ParticleStyle }
  | { type: "size"; id: number; w: number; h: number; density: number }
  | { type: "point"; id: number; point: { x: number; y: number } | null }
  | { type: "remove"; id: number }
  | { type: "pause"; value: boolean };

type Layer = ReturnType<typeof particleField> & {
  ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
  w: number;
  h: number;
  time: number;
};

// The worker and main-thread fallback share the same clock and drawing code.
export function createRenderer() {
  const layers = new Map<number, Layer>();
  let paused = true,
    frame = 0,
    previous = 0;
  function draw(layer: Layer, dt: number) {
    const { ctx, w, h, paint } = layer;
    if (!w || !h) return;
    layer.time += dt;
    ctx.clearRect(0, 0, w, h);
    paint(ctx, w, h, layer.time, dt * 30);
  }
  function animate(now: number) {
    const elapsed = now - previous;
    if (elapsed >= (layers.size > 3 ? 47 : 31)) {
      previous = now;
      for (const layer of layers.values()) draw(layer, Math.min(elapsed, 48) / 1000);
    }
    frame = requestAnimationFrame(animate);
  }
  function schedule() {
    if (paused || !layers.size) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) frame = requestAnimationFrame(animate);
  }
  return (message: CardMessage) => {
    if (message.type === "pause") {
      paused = message.value;
      schedule();
      return;
    }
    const { id } = message;
    if (message.type === "mount") {
      const ctx = message.canvas.getContext("2d");
      if (ctx && "clearRect" in ctx) layers.set(id, { ...particleField(message.variant), ctx, w: 0, h: 0, time: 0 });
      schedule();
      return;
    }
    if (message.type === "remove") {
      layers.delete(id);
      schedule();
      return;
    }
    const layer = layers.get(id);
    if (!layer) return;
    if (message.type === "point") {
      layer.pointer.active = !!message.point;
      if (message.point) Object.assign(layer.pointer, message.point);
      return;
    }
    const { w, h, density } = message;
    layer.w = w;
    layer.h = h;
    layer.ctx.canvas.width = Math.round(w * density);
    layer.ctx.canvas.height = Math.round(h * density);
    layer.ctx.setTransform(density, 0, 0, density, 0, 0);
    draw(layer, 0);
  };
}
