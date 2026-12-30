import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Award,
  CalendarCheck,
  Download,
  Film,
  Flame,
  Medal,
  Play,
  Share2,
  Sparkles,
  Star,
  Trophy,
} from "lucide-react";
import { achievements, type ClubProps, type RecordStats } from "@/lib/ascent-club";
import { formatDate } from "@/lib/booking";
import { draw, slides, type Art } from "./art";
import s from "./club.module.css";

function save(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function load(src?: string | null) {
  if (!src) return;
  const image = new Image();
  image.src = src;
  try {
    await image.decode();
    return image;
  } catch {
    return;
  }
}

function Poster({
  name,
  avatar,
  level,
  stats,
  period,
}: Pick<ClubProps, "name" | "avatar" | "level"> & { stats: RecordStats; period: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [art, ready] = useState<Art>();
  const [photo, setPhoto] = useState<File>();
  const [clip, setClip] = useState<File>();
  const [mode, setMode] = useState<"play" | "save" | null>(null);
  const [error, fail] = useState("");
  const label = period.length === 7 ? formatDate(period + "-01", { month: "long", year: "numeric" }) : period;
  const fileName = period ? "Ascent-Wrapped-" + period : "Ascent-Player-Card";
  useEffect(() => {
    let disposed = false;
    setPhoto(undefined);
    setClip(undefined);
    ready(undefined);
    void Promise.all([load(avatar), load("/ascent-logo.png"), document.fonts.ready]).then(
      ([portrait, logo]) => {
        if (disposed || !ref.current) return;
        const asset = {
          stats,
          name,
          avatar: portrait,
          logo,
          level: level ?? "Ascent Pickleball",
          period: label,
        };
        draw(ref.current, asset);
        ready(asset);
        ref.current.toBlob((blob) => {
          if (!disposed && blob) setPhoto(new File([blob], fileName + ".png", { type: "image/png" }));
        });
      },
    );
    return () => {
      disposed = true;
    };
  }, [stats, avatar, label, name, level, fileName]);

  useEffect(() => {
    if (!mode || !art || !ref.current) return;
    const canvas = ref.current;
    let request = 0,
      last = -1,
      recorder: MediaRecorder | undefined,
      stream: MediaStream | undefined,
      disposed = false;
    const chunks: Blob[] = [];
    const stop = () => {
      if (recorder && recorder.state !== "inactive") recorder.stop();
      setMode(null);
    };
    const hidden = () => {
      if (document.hidden) {
        disposed = true;
        if (mode === "save")
          fail("Recording stopped when the screen was hidden. Keep this tab open and try again.");
        stop();
      }
    };
    try {
      draw(canvas, art, true);
      if (mode === "save") {
        // Generic MP4 can select VP9. Prefer H.264 for phone galleries and social sharing.
        const type = ["video/mp4;codecs=avc1.42E028", "video/mp4", "video/webm;codecs=vp8", "video/webm"]
          .find((t) => MediaRecorder.isTypeSupported(t));
        if (!type) throw Error();
        stream = canvas.captureStream(24);
        recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4500000 });
        recorder.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        recorder.onstop = () => {
          if (disposed) return;
          if (!chunks.length) {
            fail("No video was captured. Please try recording again.");
            return;
          }
          const file = new File(chunks, fileName + (type.startsWith("video/mp4") ? ".mp4" : ".webm"), {
            type: type.split(";")[0],
          });
          setClip(file);
        };
        recorder.onerror = () => {
          disposed = true;
          fail("Recording failed. Save the image instead.");
          stop();
        };
        recorder.start();
      }
      const start = performance.now();
      function frame(now: number) {
        const time = Math.max(0, now - start) / 1000;
        if (time >= 10) {
          stop();
          return;
        }
        if (time - last >= 1 / 30) {
          draw(canvas, art!, true, time);
          last = time;
        }
        request = requestAnimationFrame(frame);
      }
      request = requestAnimationFrame(frame);
      document.addEventListener("visibilitychange", hidden);
    } catch {
      fail("Video recording isn’t supported here. You can still save a photo.");
      setMode(null);
    }
    return () => {
      cancelAnimationFrame(request);
      document.removeEventListener("visibilitychange", hidden);
      if (recorder && recorder.state !== "inactive") {
        disposed = true;
        recorder.stop();
      }
      stream?.getTracks().forEach((t) => t.stop());
      draw(canvas, art);
    };
  }, [mode, art, fileName]);

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if ((err as Error).name !== "AbortError")
        fail("Sharing unavailable. Save the file to share from your device.");
    }
  };
  return (
    <div className={s.poster}>
      <canvas
        ref={ref}
        role="img"
        width="1080"
        height="1350"
        aria-label={
          name +
          " · " +
          (label || level || "Player card") +
          " · " +
          stats.played +
          " games, " +
          stats.wins +
          " wins"
        }
      />
      {mode ? (
        <button className={s.secondary} onClick={() => setMode(null)}>
          {mode === "play" ? "Stop preview" : "Cancel recording"}
        </button>
      ) : (
        <div className={s.buttons}>
          <button disabled={!photo} className={s.primary} onClick={() => photo && save(photo)}>
            <Download size={17} /> Save photo
          </button>
          {photo && navigator.canShare?.({ files: [photo] }) && (
            <button className={s.secondary} onClick={() => share(photo)}>
              <Share2 size={16} /> Share
            </button>
          )}
          {period && art && (
            <>
              <button
                className={s.secondary}
                onClick={() => {
                  fail("");
                  setMode("play");
                }}
              >
                <Play size={16} /> Play recap
              </button>
              {clip ? (
                <>
                  <button className={s.primary} onClick={() => save(clip)}>
                    <Download size={16} /> Save video
                  </button>
                  {navigator.canShare?.({ files: [clip] }) && (
                    <button className={s.secondary} onClick={() => share(clip)}>
                      Share video
                    </button>
                  )}
                </>
              ) : (
                typeof MediaRecorder !== "undefined" && (
                  <button
                    className={s.secondary}
                    onClick={() => {
                      fail("");
                      setMode("save");
                    }}
                  >
                    <Film size={16} /> Create video
                  </button>
                )
              )}
            </>
          )}
        </div>
      )}
      {mode === "save" && <p role="status">Recording a 10-second story. Keep this screen open.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

function Rating({ stats }: { stats: RecordStats }) {
  const values = stats.history;
  const min = Math.min(1000, ...values),
    max = Math.max(1000, ...values);
  const positions = values.map((v, i) => [
    10 + (480 * i) / Math.max(1, values.length - 1),
    105 - ((v - min) * 90) / Math.max(1, max - min),
  ]);
  const badgeIcons = [Medal, Flame, CalendarCheck, Star, Trophy, Award];
  return (
    <>
      <section className={s.box}>
        <div className={s.row}>
          <h2>Ascent Rating</h2>
          <b className={s.tag}>Club only</b>
        </div>
        {stats.rating !== null ? (
          <>
            <div className={s.big}>
              {stats.rating}{" "}
              <small>
                {(stats.change ?? 0) > 0 ? "+" : ""}
                {stats.change} last game
              </small>
            </div>
            <svg
              viewBox="0 0 500 120"
              className={s.graph}
              role="img"
              aria-label={"Recent ratings " + values.join(", ")}
            >
              {[15, 60, 105].map((y) => (
                <path d={"M0 " + y + "h500"} stroke="#e0e8e0" key={y} />
              ))}
              <polyline
                points={positions.map((p) => p.join(",")).join(" ")}
                stroke="#196345"
                strokeWidth={5}
                strokeLinejoin="round"
                fill="none"
              />
              {positions.map(([x, y], i) => (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={i === values.length - 1 ? 8 : 5}
                  fill="#ccff78"
                  stroke="#17603f"
                  strokeWidth={3}
                >
                  <title>{values[i]}</title>
                </circle>
              ))}
            </svg>
            <small>
              Last {values.length} scored {values.length === 1 ? "game" : "games"}
            </small>
          </>
        ) : (
          <p>Play a scored game with your account to get rated.</p>
        )}
        <details>
          <summary>How it works</summary>
          <p>
            Start at 1,000. Add 10 for a win or subtract 10 for a loss, plus up to 5 in the same direction for
            the score margin. Draws stay level. Only account-linked Paddle Stack scores count. This is
            independent of DUPR.
          </p>
        </details>
      </section>
      <section className={s.box}>
        <h2>Achievements</h2>
        <div className={s.badges}>
          {achievements(stats).map(({ label, count, goal }, i) => {
            const Icon = badgeIcons[i];
            return (
              <div key={label} data-earned={count >= goal}>
                <span>
                  <Icon size={25} />
                </span>
                <strong>{label}</strong>
                <small>
                  {count >= goal
                    ? "Earned"
                    : count +
                      " / " +
                      goal +
                      " " +
                      ["wins", "straight wins", "play days", "games", "wins", "team points"][i]}
                </small>
              </div>
            );
          })}
        </div>
      </section>
      <Link className={s.entry} href="/club?view=wrapped">
        <Sparkles />
        <span>
          <strong>Ascent Wrapped</strong>
          <small>Replay your month or year</small>
        </span>
        ↗
      </Link>
    </>
  );
}

export function PlayerStudio({
  stats,
  wrapped,
  period,
  change,
  ...props
}: ClubProps & {
  stats: RecordStats;
  wrapped: boolean;
  period: string;
  change: (v: string) => void;
}) {
  const month = props.today.slice(0, 7),
    year = Number(month.slice(0, 4));
  const annual = period.length === 4;
  return (
    <div className={s.cols}>
      <div className={s.stack}>
        {wrapped && (
          <div className={s.box}>
            <h2>Ascent Wrapped</h2>
            <div className={s.choices}>
              {["Monthly", "Yearly"].map((text, i) => (
                <button
                  key={text}
                  aria-pressed={annual === !!i}
                  onClick={() => change(i ? String(year) : month)}
                >
                  {text}
                </button>
              ))}
            </div>
            <div className={s.form}>
              {annual ? (
                <label>
                  Year
                  <select value={period} onChange={(e) => change(e.target.value)}>
                    {Array.from(
                      { length: Math.max(1, year - Number(stats.first?.slice(0, 4) ?? year) + 1) },
                      (_, i) => (
                        <option key={i}>{year - i}</option>
                      ),
                    )}
                  </select>
                </label>
              ) : (
                <label>
                  Month
                  <input
                    type="month"
                    max={month}
                    value={period}
                    onChange={(e) => {
                      if (/^\d{4}-\d\d$/.test(e.target.value) && e.target.value <= month)
                        change(e.target.value);
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        )}
        {(!wrapped || stats.played > 0) && <Poster {...props} stats={stats} period={wrapped ? period : ""} />}
        {!wrapped && (
          <Link href="/profile" className={s.refresh}>
            Edit profile photo and nickname ↗
          </Link>
        )}
      </div>
      <div className={s.stack}>
        {!wrapped ? (
          <Rating stats={stats} />
        ) : stats.played ? (
          <section className={s.box}>
            <h2>Your highlights</h2>
            {slides(stats).map(([value, label, caption]) => (
              <div className={s.rule} key={label}>
                <span>
                  <strong>{label}</strong>
                  <small>{caption}</small>
                </span>
                <b>{value}</b>
              </div>
            ))}
            {stats.partner && (
              <div className={s.line}>
                <small>Most played partner · {stats.together} games</small>
                <strong>{stats.partner}</strong>
              </div>
            )}
            <p>Only scored Paddle Stack games count. Partner names stay off the exported recap.</p>
          </section>
        ) : (
          <section className={s.box}>
            <h2>No scored games this period</h2>
            <p>Try another month or year, or join an open play session.</p>
            <Link href="/book?play=open" className={s.primary}>
              Find open play
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
