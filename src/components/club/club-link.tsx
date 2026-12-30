import Link from "next/link";
import { ArrowUpRight, Trophy } from "lucide-react";
import css from "./club.module.css";

export function ClubLink() {
  return (
    <Link className={css.entry} href="/club" prefetch={false}>
      <Trophy size={24} />
      <span>
        <strong>Ascent Club</strong>
        <small>Player card, events, coaching & rewards</small>
      </span>
      <ArrowUpRight size={20} />
    </Link>
  );
}
