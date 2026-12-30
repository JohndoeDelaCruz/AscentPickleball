import { particleField } from "@/lib/card-particles";
import type { RecordStats } from "@/lib/ascent-club";
import { achievements, highlights } from "@/lib/achievements";

export type Art = {
  stats: RecordStats;
  name: string;
  level: string;
  period: string;
  avatar?: HTMLImageElement;
  logo?: HTMLImageElement;
};
const lime = "#ceff68",
  ink = "#0b3026",
  pale = "#edffd7",
  mint = "#8fd2ac";
export function slides(s: RecordStats) {
  return [
    [String(s.played), "matches played", s.visits + (s.visits === 1 ? " day" : " days") + " at Ascent"],
    [String(s.wins), "wins", Math.round((100 * s.wins) / Math.max(1, s.played)) + "% win rate"],
    [String(s.streak), "wins in a row", "Your longest streak"],
    [
      Math.floor(s.minutes / 60) + "h " + (s.minutes % 60) + "m",
      "on court",
      s.sessions + (s.sessions === 1 ? " open play session" : " open play sessions"),
    ],
    [String(s.points), "team points", "Across all your scored games"],
  ];
}

let exportField: ReturnType<typeof particleField> | undefined;
export function draw(canvas: HTMLCanvasElement, art: Art, story = false, time = 0, photo = false) {
  const c = canvas.getContext("2d")!;
  const { name, stats: s, avatar, logo, level, period } = art;
  const w = 1080,
    h = story ? 1920 : 1350;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const index = Math.min(4, Math.floor(time / 2));
  const flip = story && index % 2 === 1;
  const bg = flip ? lime : ink,
    fg = flip ? ink : pale,
    accent = flip ? ink : lime;
  const p = story ? 1 - Math.pow(1 - Math.min(1, (time % 2) * 2.5), 4) : 1;
  const font = getComputedStyle(canvas).fontFamily || "Arial";
  function rect(x: number, y: number, width: number, height: number, r: number, fill: string) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, width, height, r);
    c.fill();
  }
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    width = 950,
    weight = 750,
    align: CanvasTextAlign = "left",
  ) {
    c.fillStyle = color;
    c.textAlign = align;
    const type = () => {
      c.font = weight + " " + size + "px " + font;
    };
    type();
    while (c.measureText(value).width > width && size > 23) {
      size -= 2;
      type();
    }
    c.fillText(value, x, y, width);
  }
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  if (photo || story) {
    c.save();
    c.scale(3, 3);
    exportField ??= particleField("badge");
    exportField.paint(c, w / 3, story ? 260 : 153, time);
    c.restore();
  }
  if (logo) c.drawImage(logo, 52, story ? 180 : 44, 100, 100);
  text("ASCENT", 163, story ? 248 : 112, 43, fg);
  text(period ? "WRAPPED" : "PLAYER CARD", 1012, story ? 247 : 111, 33, accent, 420, 800, "right");
  const y = story ? 475 : 286;
  c.save();
  c.translate(187, y);
  c.beginPath();
  c.arc(0, 0, 123, 0, 2 * Math.PI);
  c.fillStyle = accent;
  c.fill();
  c.beginPath();
  c.arc(0, 0, 115, 0, 2 * Math.PI);
  c.clip();
  if (avatar) c.drawImage(avatar, -115, -115, 230, 230);
  else
    text(
      name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => Array.from(n)[0])
        .join("")
        .toUpperCase(),
      0,
      33,
      92,
      bg,
      200,
      800,
      "center",
    );
  c.restore();
  text(name, 350, y + 4, 77, fg, 664);
  text(period || level, 353, y + 68, 41, accent, 644, 600);
  if (story) {
    const [value, label, caption] = slides(s)[index];
    for (let i = 0; i < 5; i++) {
      rect(65 + i * 191, 315, 176, 10, 5, flip ? "#0b302633" : "#eefbd344");
      if (i <= index) rect(65 + i * 191, 315, 176 * (i === index ? (time % 2) / 2 : 1), 10, 5, fg);
    }
    c.save();
    c.translate(540, 1020 + 90 * (1 - p));
    c.scale(0.8 + p * 0.2, 0.8 + p * 0.2);
    text(value, 0, 65, 350, accent, 960, 850, "center");
    c.restore();
    text(label, 540, 1235, 90, fg, 960, 750, "center");
    text(caption, 540, 1330, 46, fg, 940, 500, "center");
    rect(65, 1495, 950, 114, 57, accent);
    text("ASCENT PICKLEBALL   /   " + period.toUpperCase(), 540, 1567, 38, bg, 860, 750, "center");
    return;
  }
  rect(60, 461, 960, 315, 56, lime);
  text(period ? "MATCHES PLAYED" : "ASCENT RATING", 110, 543, 39, ink);
  text(
    period ? String(s.played) : s.rating === null ? "Unrated" : String(s.rating),
    102,
    713,
    158,
    ink,
    625,
    850,
  );
  c.save();
  c.translate(877, 615);
  c.rotate(0.35);
  c.strokeStyle = ink;
  c.lineWidth = 9;
  c.strokeRect(-77, -110, 154, 220);
  c.beginPath();
  for (const y of [-40, 0, 40]) {
    c.moveTo(-77, y);
    c.lineTo(77, y);
  }
  c.moveTo(0, -110);
  c.lineTo(0, -40);
  c.moveTo(0, 40);
  c.lineTo(0, 110);
  c.stroke();
  c.restore();
  const metrics = period
    ? [
        [s.wins, "Wins"],
        [s.streak, "Best streak"],
        [s.minutes, "Minutes"],
      ]
    : [
        [s.played, "Played"],
        [s.wins, "Wins"],
        [s.played ? Math.round((100 * s.wins) / s.played) + "%" : "—", "Win rate"],
      ];
  metrics.forEach(([v, k], i) => {
    text(String(v), 220 + i * 320, 920, 88, pale, 280, 780, "center");
    text(String(k), 220 + i * 320, 985, 40, mint, 285, 550, "center");
  });
  const badges = period ? [] : highlights(achievements(s));
  const label = period
    ? s.visits + (s.visits === 1 ? " day" : " days") + " played   /   " + s.points + " team points"
    : badges.length
      ? badges.map((a) => a.label).join("   /   ")
      : s.played
        ? "Chasing the first win"
        : "Ready for the first rally";
  rect(60, 1050, 960, 104, 40, "#215443");
  text(label, 540, 1117, 39, pale, 890, 660, "center");
  text("ASCENT PICKLEBALL", 64, 1264, 35, lime);
  text("LUPAO, PH", 1012, 1264, 34, pale, 400, 600, "right");
}
