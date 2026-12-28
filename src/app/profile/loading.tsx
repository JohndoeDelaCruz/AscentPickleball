import { Ace } from "@/components/ace";
import layout from "@/components/player-page.module.css";
import bookings from "@/components/booking-layout.module.css";
import styles from "@/components/player-profile.module.css";

export default function LoadingProfile() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`} aria-busy="true">
      <header className={`${bookings.banner} ${styles.banner}`}>
        <h1>My <em>profile</em></h1>
      </header>
      <div role="status" className={bookings.placeholders}>
        <span className="sr-only">Loading profile…</span>
        <span aria-hidden="true"><Ace scene="practice" /></span><span aria-hidden="true" />
      </div>
    </main>
  );
}
