import type { Metadata } from "next";
import Link from "next/link";
import {
  Clock3,
  Users,
  CircleDot,
  CalendarDays,
  Footprints,
  CloudRain,
  ArrowUpRight,
} from "lucide-react";
import booking from "@/components/booking-layout.module.css";
import { GuidePage } from "@/components/guide-page";
import { activeCourts } from "@/lib/courts";
import { playerOpenPlayBookingPath } from "@/lib/player";
import { getVenue } from "@/lib/data";
import {
  equipmentPackageLabel,
  money,
  openPlayCapacityLabel,
} from "@/lib/booking";

export const metadata: Metadata = {
  title: "Court rules",
  description:
    "Court time, player capacity, equipment rental, etiquette, weather, and safety rules.",
};

export default async function CourtRulesPage() {
  const { venue } = await getVenue();
  const hasOpenPlay = Boolean(venue.schedule_config || venue.open_play_enabled);
  const sections = [
    {
      icon: Clock3,
      id: "court-time",
      title: "Court time",
      rules: [
        "Please arrive 10 minutes before your scheduled booking.",
        "Court reservations are hourly. Kindly start and finish on time.",
        "Once your booking ends, please leave the court for the next players.",
        "If the court is available, you may start up to 10 minutes early.",
        "If the next booking is a no-show, you may continue for 10 minutes only. After that, please book an extension, subject to availability.",
      ],
    },
    {
      icon: Users,
      id: "court-capacity",
      title: "Court capacity",
      rules: [
        venue.schedule_config
          ? "Private bookings follow the player limit shown for the selected court time."
          : `Maximum of ${venue.private_court_capacity} players per court for a private booking.`,
        ...(venue.schedule_config
          ? [
              "Open-play capacity applies separately to each session. Check the selected session's player limit before booking. Players share the active courts and rotate between games.",
            ]
          : venue.open_play_enabled
            ? [
                `Open play: ${openPlayCapacityLabel(venue.open_play_capacity, activeCourts(venue.courts).length)}. Players share the courts and rotate between games.`,
              ]
            : []),
      ],
    },
    {
      icon: CircleDot,
      id: "equipment-rental",
      title: "Equipment rental",
      rules: [
        `${money(venue.equipment_rental_price)} per paddle, per session. Each rental set includes ${equipmentPackageLabel(venue.equipment_ball_count)}.`,
        "Please return all borrowed equipment after use.",
        "A ₱150 replacement fee will be charged for intentionally damaged or lost paddles.",
      ],
    },
    {
      icon: Footprints,
      id: "court-etiquette",
      title: "Court etiquette",
      rules: [
        "Wear proper athletic shoes.",
        "Keep the court clean. Please dispose of trash properly.",
        "No smoking or alcoholic drinks inside the court.",
        "Respect other players, staff, and officials.",
        "Use appropriate language and practice good sportsmanship.",
        "Supervise children at all times.",
      ],
    },
    {
      icon: CloudRain,
      id: "weather-safety",
      title: "Weather & safety",
      rules: [
        "Play at your own risk.",
        "Management may suspend play due to rain or unsafe court conditions.",
        "Report any accidents or damaged equipment to staff immediately.",
      ],
    },
  ];
  return (
    <GuidePage
      label="Court rules"
      sections={sections.map(({ rules, ...section }) => ({
        ...section,
        content: <ul>{rules.map((rule, i) => <li key={i}>{rule}</li>)}</ul>,
      }))}
      footer={(
        <>
          <h2>Play fair. Play safe. <em>Have fun!</em></h2>
          <p>Thank you for choosing {venue.name}.</p>
        </>
      )}
    >
      <h1>Court <em>rules</em></h1>
      <div className={booking.actions}>
        <Link href="/book"><CalendarDays size={17} aria-hidden="true" /> Book a court</Link>
        {hasOpenPlay && (
          <Link href={playerOpenPlayBookingPath}>Open play <ArrowUpRight size={16} aria-hidden="true" /></Link>
        )}
      </div>
    </GuidePage>
  );
}
