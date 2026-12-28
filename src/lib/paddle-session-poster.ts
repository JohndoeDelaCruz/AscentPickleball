import { formatDate, formatHour } from "./booking";
import type { MonthlyLeaderboard, StackBoard, StackRankings } from "./paddle-stack";

type SessionData = Pick<StackBoard, "play_date" | "start_hour" | "end_hour" | "status" | "rankings">;
type PosterPlayer = Pick<StackRankings["players"][number], "id" | "rank" | "name" | "wins" | "losses" | "draws" | "played">;
type MonthlyData = Pick<MonthlyLeaderboard, "month" | "current_month" | "minimum_sessions"> & {
  rankings: { minimum_games: number; players: PosterPlayer[] };
};
export type PosterData = SessionData | MonthlyData;

// Use the unique position as the photo key. Multiple players can share the same place.
export function monthlyPoster(data: MonthlyLeaderboard) {
  const avatars: Record<string, string> = {};
  const players = data.players.map(({ position, place, name, wins, losses, draws, played, avatar_data, leader_photo }) => {
    const id = String(position);
    const photo = avatar_data ?? leader_photo;
    if (photo) avatars[id] = photo;
    return { id, rank: place, name, wins, losses, draws, played };
  });
  const board: MonthlyData = {
    month: data.month, current_month: data.current_month, minimum_sessions: data.minimum_sessions,
    rankings: { minimum_games: data.minimum_matches, players },
  };
  return { board, avatars };
}

export type PosterFormat = "feed" | "story";
export const posterHeight = { feed: 1350, story: 1920 };
const posterPageSize = 6;

export function posterPages(board: PosterData) {
  return Math.ceil((board.rankings?.players.length ?? 0) / posterPageSize);
}

// Distribute the list evenly so the last image never has a lone player after a full page.
export function posterRows(board: PosterData, page: number): PosterPlayer[] {
  const players = board.rankings?.players ?? [];
  const pages = posterPages(board);
  if (!pages || page < 0 || page >= pages) return [];
  const start = Math.ceil(page * players.length / pages);
  return players.slice(start, Math.ceil((page + 1) * players.length / pages));
}

export function posterFilename(board: PosterData, format: PosterFormat, page: number | null) {
  const suffix = page === null ? "photo" : "standings-" + (page + 1);
  if ("month" in board) return `ascent-monthly-${board.month.slice(0, 7)}-${suffix}-${format}.png`;
  return `ascent-open-play-${board.play_date}-${board.start_hour}h-${suffix}-${format}.png`;
}

async function image(src: string) {
  const asset = new Image();
  asset.src = src;
  await asset.decode();
  return asset;
}

const lime = "#cefc70";
const dark = "#092e24";
const paper = "#f8fff3";
const rate = new Intl.NumberFormat("en-PH", { style: "percent" });

export async function createPaddlePoster(
  board: PosterData, format: PosterFormat, page: number | null, photo?: File,
  avatars: Record<string, string> = {},
) {
  const canvas = document.createElement("canvas");
  const w = canvas.width = 1080;
  const h = canvas.height = posterHeight[format];
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const css = getComputedStyle(document.body);
  const body = css.getPropertyValue("--font-admin").trim() || "sans-serif";
  const display = css.getPropertyValue("--font-display").trim() || "sans-serif";
  const url = photo && page === null ? URL.createObjectURL(photo) : null;
  try {
    const rows = page === null ? [] : posterRows(board, page);
    const [logo, court, group, portraits] = await Promise.all([
      image("/ascent-logo.png"), image("/ascent-courts-panorama.jpg"), url ? image(url) : undefined,
      Promise.all(rows.map(({ id }) => {
        const src = avatars[id];
        if (!src || !/^data:image\/(webp|png|jpeg);base64,/i.test(src)) return null;
        return image(src).catch(() => null);
      })),
      document.fonts.load("800 150px " + display), document.fonts.load("700 42px " + body),
      document.fonts.load("500 30px " + body),
    ]);

    const text = (value: string, x: number, y: number, size: number, color: string,
      maxWidth: number, weight = 700, align: CanvasTextAlign = "left", family = body) => {
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.font = weight + " " + size + "px " + family;
      // Keep long display names legible without letting them run into the record.
      const width = ctx.measureText(value).width;
      if (width > maxWidth) {
        ctx.font = weight + " " + Math.max(27, Math.floor(size * maxWidth / width)) + "px " + family;
        if (ctx.measureText(value).width > maxWidth) {
          const letters = Array.from(value);
          while (letters.length && ctx.measureText(letters.join("") + "…").width > maxWidth) letters.pop();
          value = letters.join("") + "…";
        }
      }
      ctx.fillText(value, x, y);
    };
    const band = (y: number, height: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y + 43);
      ctx.lineTo(w, y);
      ctx.lineTo(w, y + height);
      ctx.lineTo(0, y + 43 + height);
      ctx.fill();
    };
    const framed = (asset: HTMLImageElement, top: number, height: number, fit: boolean, frameWidth = w) => {
      const scale = (fit ? Math.min : Math.max)(frameWidth / asset.naturalWidth, height / asset.naturalHeight);
      const width = asset.naturalWidth * scale;
      const scaledHeight = asset.naturalHeight * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, frameWidth, height);
      ctx.clip();
      ctx.drawImage(asset, (frameWidth - width) / 2, top + (height - scaledHeight) / 2, width, scaledHeight);
      ctx.restore();
    };

    const story = format === "story";
    const top = story ? 190 : 44;
    const bottom = h - (story ? 215 : 62);
    const strip = top + (story ? 366 : 300);
    const monthly = "month" in board;
    const date = monthly ? formatDate(board.month, { month: "long", year: "numeric" })
      : formatDate(board.play_date, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    const period = monthly ? "MONTHLY RANKINGS" : formatHour(board.start_hour) + " – " + formatHour(board.end_hour);
    const final = monthly ? board.month < board.current_month : board.status === "closed";
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, w, h);
    framed(court, 0, strip + 120, false);
    const shade = ctx.createLinearGradient(0, 0, w, strip);
    shade.addColorStop(0, "#031f1bf5");
    shade.addColorStop(1, "#09291c88");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, strip + 120);
    ctx.fillStyle = dark;
    ctx.fillRect(0, strip + 84, w, 45);
    ctx.drawImage(logo, 44, top - 14, 136, 136);
    text("ASCENT PICKLEBALL", 187, top + 63, 34, paper, 575, 800);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = [lime, "#cefc70aa", "#cefc7066"][i];
      ctx.beginPath();
      const x = 889 + 46 * i;
      ctx.moveTo(x, top + 20);
      ctx.lineTo(x + 31, top + 20);
      ctx.lineTo(x + 5, top + 74);
      ctx.lineTo(x - 26, top + 74);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(50, strip - 9);
    ctx.transform(1, -.04, -.16, 1, 0, 0);
    const titleSize = story ? 218 : 198;
    ctx.font = "800 " + titleSize + "px " + display;
    const firstWord = ctx.measureText("OPEN").width;
    const spacing = 39;
    ctx.scale(944 / (firstWord + spacing + ctx.measureText("PLAY").width), 1);
    ctx.fillStyle = paper;
    ctx.fillText("OPEN", 0, 0);
    ctx.fillStyle = lime;
    ctx.fillText("PLAY", firstWord + spacing, 0);
    ctx.restore();
    band(strip, 87, lime);
    ctx.save();
    ctx.translate(0, strip + 99);
    ctx.rotate(-.04);
    text(date.toUpperCase(), 62, 0, 33, dark, 524, 800);
    text(period, 1018, 0, 33, dark, 407, 800, "right");
    ctx.restore();

    const start = strip + 174;
    if (page === null) {
      const asset = group ?? court;
      const height = bottom - start - 63;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(44, start, 992, height, 22);
      ctx.clip();
      ctx.translate(44, 0);
      ctx.fillStyle = "#164838";
      ctx.fillRect(0, start, w, height);
      framed(asset, start, height, Boolean(group), 992);
      ctx.restore();
    } else {
      const heading = final ? "FINAL STANDINGS" : monthly ? "CURRENT STANDINGS" : "SESSION STANDINGS";
      text(heading, 56, start + 39, 42, paper, 567, 800, "left", display);
      text("RECORD", 756, start + 36, 24, "#c2dbcd", 206, 700, "center");
      text("WIN RATE", 1006, start + 36, 24, "#c2dbcd", 167, 700, "right");
      const rowHeight = Math.floor((bottom - start - 148) / Math.max(rows.length, 3));
      rows.forEach((player, i) => {
        const y = start + 65 + i * rowHeight;
        const first = player.rank === 1;
        const ink = first ? dark : paper;
        ctx.fillStyle = first ? lime : i % 2 ? "#174738" : "#123e31";
        ctx.beginPath();
        ctx.roundRect(44, y, 992, rowHeight - 9, 17);
        ctx.fill();
        const base = y + (rowHeight - 9) / 2;
        text(String(player.rank ?? "–"), 92, base + 16, 48, first ? dark : lime, 74, 800, "center", display);
        const portrait = portraits[i];
        const radius = story ? 42 : 36;
        const center = 178;
        ctx.save();
        ctx.beginPath();
        ctx.arc(center, base, radius, 0, 2 * Math.PI);
        ctx.fillStyle = first ? dark : "#d8ede1";
        ctx.fill();
        ctx.clip();
        if (portrait) {
          const { naturalWidth: width, naturalHeight: height } = portrait;
          const side = Math.min(width, height);
          ctx.drawImage(portrait, (width - side) / 2, (height - side) / 2, side, side,
            center - radius, base - radius, radius * 2, radius * 2);
        } else {
          const initials = player.name.trim().split(/\s+/).slice(0, 2)
            .map(word => Array.from(word)[0]).join("").toLocaleUpperCase();
          ctx.textBaseline = "middle";
          text(initials, center, base, 29, first ? lime : dark, radius * 1.7, 800, "center");
        }
        ctx.restore();
        text(player.name, 240, base + 13, 39, ink, 371);
        const record = player.wins + "W " + player.losses + "L" + (player.draws ? " " + player.draws + "D" : "");
        text(record, 756, base + 11, 32, ink, 230, 600, "center");
        text(rate.format(player.wins / player.played), 1006, base + 14, 43, ink, 135, 800, "right");
      });
      const minimum = board.rankings?.minimum_games;
      const qualification = monthly ? `${minimum} games across ${board.minimum_sessions} sessions to qualify`
        : minimum ? minimum + " games to qualify" : "";
      text(qualification, 59, bottom - 39, 26, "#bed8c9", 735, 500);
      if (posterPages(board) > 1) text((page + 1) + " / " + posterPages(board), 1019, bottom - 39, 27, paper, 202, 700, "right");
    }
    text("GOOD GAMES. HIGHER TOGETHER.", 57, bottom + 14, 31, lime, 805, 800, "left", display);
    ctx.fillStyle = lime;
    ctx.fillRect(877, bottom + 1, 146, 6);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("PNG export unavailable");
    return new File([blob], posterFilename(board, format, page), { type: "image/png" });
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}
