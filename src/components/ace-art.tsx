import artwork from "./ace.svg";
import styles from "./ace-art.module.css";

// The sprite contains only artwork. Transform its small layers independently,
// so a ball can move without repainting an entire scoreboard.
const scenes = {
  warmup: ["jump", "stars"],
  waiting: ["bench", "kick", "swing", "dots"],
  next: ["ready", "alert"],
  rally: ["playerLeft", "playerRight", "net", "rallyBall"],
  drink: ["thirst", "bottle"],
  wave: ["waveBase", "waveArm"],
  champion: ["champ", "stars", "confetti"],
  sleep: ["nap", "snore"],
  practice: ["bounce", "juggle", "ball"],
  victory: ["dance", "confetti", "stars"],
  watch: ["clock", "watch", "tick"],
  whistle: ["ref", "sound"],
  highFive: ["pair", "leftHand", "rightHand", "flash"],
  leave: ["packed", "packBat", "bag"],
  trophy: ["polish", "cloth", "shine"],
  hammock: ["poles", "lounge", "snore"],
  cart: ["shopper", "cart"],
  payment: ["catch", "coin"],
  stock: ["inspect", "box"],
  calculate: ["math", "press"],
  morning: ["stretch", "stars"],
  afternoon: ["bounce", "juggle", "ball"],
  evening: ["waveBase", "waveArm", "moon"],
} as const;

export type AceScene = keyof typeof scenes;

export default function AceArt({ scene }: { scene: AceScene }) {
  return scenes[scene].map(part => (
    <i key={part} className={styles.layer} data-part={part}>
      <svg viewBox="0 0 144 112" fill="none" stroke="#10382e"
        strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        <use href={`${artwork.src}#${part}`} />
      </svg>
    </i>
  ));
}
