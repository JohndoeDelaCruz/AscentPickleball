const palettes = {
  club: ["#daff66", "#85e9ad", "#fff8bb", "#57d9ce", "#baff6e"],
  metric: ["#ffdf91", "#ffcd69", "#b6f5b6", "#fff8ca"],
  badge: ["#e9ff85", "#67ffc9", "#fffad9", "#7ddfd2"],
};
export type ParticleStyle = keyof typeof palettes;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

// The same seed gives the static, reduced-motion and animated cards the same composition.
export function particleField(style: ParticleStyle) {
  const metric = style === "metric";
  const badge = style === "badge";
  const index = metric ? 1 : badge ? 2 : 0;
  const scale = index ? 0.78 : 1;
  const palette = palettes[style];
  let seed = 805 + index * 207;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const points = Array.from({ length: metric ? 162 : badge ? 184 : 470 }, (_, i) => ({
    phase: random(),
    orbit: random(),
    weight: random(),
    speed: random(),
    scattered: random() < 0.31,
    color: i % palette.length,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  }));
  // Batch by color so the browser only parses each stroke color once per frame.
  points.sort((a, b) => a.color - b.color);
  const pointer = { x: 0, y: 0, active: false };
  function paint(
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    step = 0,
  ) {
    const t = time + index * 5.3;
    const centerX = w * (0.84 + 0.047 * Math.cos(t * 0.76));
    const centerY = h * (0.43 + 0.123 * Math.sin(t * 0.9));
    const radius = Math.min(100, w * 0.235, h * 0.44);
    if (!radius) return;
    const damping = Math.pow(0.65, step);
    ctx.lineCap = "round";
    let color = -1;
    for (const p of points) {
      const a = p.phase * 2 * Math.PI + t * (0.29 + p.speed * 0.24) + Math.sin(t * 0.82 + p.orbit * 7) * 0.13;
      let angle = a + 1.54 + Math.cos(a * 2 + t * 0.8) * 0.36 + 0.5 * (p.speed - 0.5);
      let x, y;
      if (p.scattered) {
        x = (0.05 + 1.05 * p.phase) * w + Math.sin(t * 0.7 + p.speed * 15) * 18;
        y = h * p.orbit + Math.cos(t * 0.74 + p.phase * 15) * 18;
        angle += p.orbit * 3;
      } else {
        const r =
          (0.24 +
            p.orbit * 0.85 +
            Math.sin(a * 2 + t * 0.8 + p.orbit * 1.1) * 0.15 +
            0.075 * Math.cos(a * 3 - t * 0.37)) *
          radius;
        x = centerX + Math.cos(a) * r * 1.23 + Math.sin(a * 2 + t) * 8;
        y = centerY + Math.sin(a) * r * 0.96;
      }
      // Repel with a small tangential force and spring back to the moving orbit.
      let push = 0;
      if (step && (pointer.active || p.x || p.y)) {
        const dx = x - pointer.x,
          dy = y - pointer.y;
        const distance = Math.sqrt(dx * dx + dy * dy) || 1;
        if (pointer.active) push = clamp(1 - distance / (radius * 1.42)) ** 2 * radius * 0.95;
        p.vx = (p.vx + ((push * (dx - 0.55 * dy)) / distance - p.x) * 0.12 * step) * damping;
        p.vy = (p.vy + ((push * (dy + 0.55 * dx)) / distance - p.y) * 0.12 * step) * damping;
        p.x += p.vx * step;
        p.y += p.vy * step;
        if (!push && Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.vx) + Math.abs(p.vy) < 0.01)
          p.x = p.y = p.vx = p.vy = 0;
        x += p.x;
        y += p.y;
        angle += push * 0.037;
      }
      if (x < -10 || x > w + 10 || y < -10 || y > h + 10) continue;
      let fade = clamp((x / w - (badge ? 0.62 : 0.45)) / 0.29);
      if (badge && y < 44) fade *= clamp((x - w + 85) / 62);
      if (metric) fade *= clamp((0.88 - y / h) * 4);
      const alpha = (0.026 + fade * 0.98) * (0.45 + 0.51 * p.weight + 0.12 * Math.sin(t * 2 + 17 * p.speed));
      ctx.globalAlpha = clamp(alpha * (p.scattered ? 0.76 : 1));
      if (color !== p.color) {
        color = p.color;
        ctx.strokeStyle = palette[color];
      }
      ctx.lineWidth = scale * (1.05 + p.weight * 1.35);
      const size = scale * (0.2 + p.speed * p.speed * 4.7 + push * 0.055);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
      ctx.stroke();
    }
  }
  return { paint, pointer };
}
