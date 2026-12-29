import type { ReactNode } from "react";
import artwork from "./courtside.svg";
import styles from "./courtside-art.module.css";
import type { CourtsideScene } from "./courtside";

function part(id: string, transform?: string) {
  return <use href={`${artwork.src}#${id}`} transform={transform} />;
}

// Keep moving layers separate from the painted court. Each SVG has a fixed
// coordinate system and only its outer box moves during a CSS animation.
function Layer({ children, motion, actor = false }: {
  children: ReactNode; motion?: string; actor?: boolean;
}) {
  return <svg className={motion} viewBox={actor ? "-120 -120 280 240" : "0 0 440 295"}
    fill="#fffbd6" focusable="false">
    {actor ? <g stroke="#0a352b" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">{children}</g> : children}
  </svg>;
}

function Actor({ x, y, scale, mirror, motion, children }: {
  x: number; y: number; scale: number; mirror?: boolean; motion?: string; children: ReactNode;
}) {
  return <div className={styles.actor} style={{
    width: `${280 * scale / 4.4}%`, height: `${240 * scale / 2.95}%`,
    left: `${(x - 120 * scale) / 4.4}%`, top: `${(y - 120 * scale) / 2.95}%`,
    transform: mirror ? "scaleX(-1)" : undefined,
  }}>
    <div className={motion}>{children}</div>
  </div>;
}

function Landscape({ scene }: { scene: CourtsideScene }) {
  const sky = scene === "morning" || scene === "winner" ? "gold" : scene === "evening" ? "dark" : "blue";
  const sun = sky === "blue" ? "translate(355 63) scale(.65)" : "translate(111 109)";
  return <>
    <Layer>{part(sky + "Sky")}</Layer>
    {sky === "gold" && <Layer motion={styles.stripes}>{part("rays")}</Layer>}
    <Layer motion={styles.sun}>
      <g transform={sun}><circle r="70" opacity=".12" /><circle r="54" opacity=".24" /></g>
    </Layer>
    <Layer><g transform={sun}>
      {sky === "dark" ? <path d="M24 28A37 37 0 1 1-6-37A42 42 0 0 0 24 28" /> : <circle r="40" />}
    </g></Layer>
    <Layer motion={styles.drift}>
      <g opacity={sky === "dark" ? .21 : .9}>
        {part("cloud", sky === "blue" ? "translate(-48 110) scale(.95)" : "translate(-48 130) scale(.95)")}
        {part("cloud", "translate(273 103) scale(1.05)")}
        {part("cloud", "translate(92 78) scale(.5)")}
        {part("cloud", "translate(332 47) scale(.4)")}
      </g>
    </Layer>
    <Layer>{part(sky + "Hills")}{part("courtFence")}{part(sky + "Floor")}</Layer>
  </>;
}

function Face({ happy = false }) {
  return <>
    <Layer actor>
      {part("aceHead")}
      {happy && <path d="M-29 8q8-19 16 0M13 8q8-19 16 0" strokeWidth="6" fill="none" />}
      {part("grin")}
    </Layer>
    {!happy && <Layer actor motion={styles.blink}>{part("eyes")}</Layer>}
  </>;
}

function Bench() {
  return <>
    <Layer>
      <ellipse cx="216" cy="265" rx="148" ry="9" fill="#073b34" opacity=".24" />
      <g stroke="#0a352b" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
        {part("bench", "translate(217 218)")}
        {part("water", "translate(124 212) scale(.8)")}
        {part("paddle", "translate(319 269) rotate(19) scale(.99)")}
      </g>
    </Layer>
    <Actor x={193} y={213} scale={1} motion={styles.kick}>
      <Layer actor><path d="M0 0V32" strokeWidth="10" />{part("shoe", "translate(0 35) scale(-.86 .86)")}</Layer>
    </Actor>
    <Actor x={239} y={213} scale={1} motion={styles.swing}>
      <Layer actor><path d="M0 0V32" strokeWidth="10" />{part("shoe", "translate(0 35) scale(.86)")}</Layer>
    </Actor>
    <Actor x={216} y={155} scale={1.17}>
      <div className={styles.breathe}><Face /></div>
      <Layer actor>
        <path d="M-50 11q-22 19-5 33M50 11q22 19 5 33" strokeWidth="9" fill="none" />
        {part("fist", "translate(-51 45) scale(.9)")}
        {part("fist", "translate(51 45) scale(.9)")}
      </Layer>
    </Actor>
  </>;
}

function Paddle({ transform }: { transform: string }) {
  return <>
    {part("paddle", transform)}
    <path d="M48 16Q62 31 74 28" fill="none" strokeWidth="10" />
    {part("fist", "translate(74 28)")}
  </>;
}

function Rally() {
  const player = <>
    <Layer actor>{part("legs")}</Layer>
    <Face />
    <Layer actor>{part("hip")}<Paddle transform="translate(73 28) rotate(22) scale(.96)" /></Layer>
  </>;
  return <>
    <Layer>
      <g fill="#073b34" opacity=".24">
        <ellipse cx="105" cy="259" rx="60" ry="9" /><ellipse cx="335" cy="259" rx="60" ry="9" />
      </g>
      <path d="M220 173V274" stroke="#0a352b" strokeWidth="10" strokeLinecap="round" />
      <path d="M220 174V273" stroke="#fffed2" strokeWidth="3" />
    </Layer>
    <Actor x={103} y={186} scale={.74} motion={styles.bonk}>{player}</Actor>
    <Actor x={337} y={186} scale={.74} mirror motion={`${styles.bonk} ${styles.slow}`}>{player}</Actor>
    <Actor x={182} y={150} scale={1} motion={styles.rally}><Layer actor>{part("tinyball")}</Layer></Actor>
  </>;
}

function Confetti() {
  return Array.from({ length: 8 }, (_, i) => (
    <div key={i} className={styles.drop} style={{ animationDelay: `-${i * .4}s` }}>
      <Layer>{["#ffa259", "#fffca3", "#eb6556", "#acff60"].map((fill, j) => {
        const n = i * 4 + j;
        return <rect key={fill} transform={`translate(${n * 47 % 440} ${n * 213 % 249}) rotate(${j % 2 ? 24 : -24})`}
          rx="1" width="5" height="11" fill={fill} />;
      })}</Layer>
    </div>
  ));
}

function Standing({ scene, portrait }: { scene: CourtsideScene; portrait?: boolean }) {
  const won = scene === "winner";
  const practice = scene === "afternoon";
  const left = scene === "next" || practice;
  return <>
    <Layer>
      <ellipse cx="214" cy={won ? 240 : 270} rx="93" ry="9" fill="#073b34" opacity=".24" />
      <g stroke="#0a352b" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
        {won && part("podium")}
        {scene === "resting" && !portrait && part("umbrella")}
      </g>
    </Layer>
    {won && <Confetti />}
    <Actor x={left ? 200 : 213} y={won ? 146 : 158} scale={won ? .94 : 1.14}
      motion={won || scene === "next" ? styles.pop : undefined}>
      <Layer actor>{part("legs")}</Layer>
      <div className={styles.breathe}>
        <Face happy={won || scene === "morning"} />
        <Layer actor>{part("hip")}</Layer>
        <RightArm scene={scene} />
      </div>
      {practice && <Layer actor motion={styles.bounce}>{part("tinyball", "translate(134 -4) scale(.91)")}</Layer>}
    </Actor>
  </>;
}

function RightArm({ scene }: { scene: CourtsideScene }) {
  switch (scene) {
    case "morning":
    case "evening":
      return <Layer actor motion={styles.wave}>
        <path d="M49 16Q76 25 83-15" strokeWidth="11" fill="none" />
        {part("hand", "translate(83 -24) rotate(24) scale(.95)")}
      </Layer>;
    case "resting":
      return <>
        <Layer actor><path d="M48 20Q64 58 78 45" fill="none" strokeWidth="10" /></Layer>
        <Layer actor motion={styles.pour}>
          {part("water", "translate(67 49) rotate(-12) scale(.97)")}
          {part("fist", "translate(64 32) scale(.96)")}
        </Layer>
      </>;
    case "winner":
      return <Layer actor>
        {part("cup", "translate(83 23) rotate(12) scale(.85)")}
        <path d="M48 16Q62 31 83 23" fill="none" strokeWidth="10" />
        {part("fist", "translate(83 23)")}
      </Layer>;
    default:
      return <Layer actor><Paddle transform={scene === "afternoon" ? "translate(72 28) rotate(89) scale(.87)" : "translate(72 28) rotate(35) scale(.85)"} /></Layer>;
  }
}

function Spark({ x, y, scale, slow }: { x: number; y: number; scale: number; slow?: boolean }) {
  return <Actor x={x} y={y} scale={scale} motion={slow ? `${styles.spark} ${styles.slow}` : styles.spark}>
    <Layer actor>{part("star")}</Layer>
  </Actor>;
}

export default function CourtsideArt({ scene, portrait }: { scene: CourtsideScene; portrait?: boolean }) {
  const actor = scene === "waiting" ? <Bench /> : scene === "playing" && !portrait ? <Rally />
    : <Standing scene={scene === "playing" ? "afternoon" : scene} portrait={portrait} />;
  if (portrait) return <div className={styles.art}>{actor}</div>;
  return <div className={styles.art}>
    <Landscape scene={scene} />
    {actor}
    <Layer>{part("front")}</Layer>
    <Spark x={110} y={138} scale={.84} />
    <Spark x={92} y={156} scale={.48} slow />
    <Spark x={379} y={130} scale={.85} slow />
    <Spark x={364} y={144} scale={.58} />
  </div>;
}
