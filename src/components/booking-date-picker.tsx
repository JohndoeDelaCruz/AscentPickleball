import { CalendarDays } from "lucide-react";
import { addDays, formatDate } from "@/lib/booking";
import { DateSlider } from "./date-slider";
import styles from "./booking-calendar.module.css";

export function BookingDatePicker({ today, date, onChange, counts }: {
  counts?: Record<string,number>;
  today: string;
  date: string;
  onChange: (date: string) => void;
}) {
  return (
    <div className={styles.picker}>
      <div className={styles.dateToolbar}>
        <h2>{formatDate(date, { month: "long", year: "numeric" })}</h2>
        <label className={styles.calendarPicker}>
          <span><CalendarDays size={16} aria-hidden="true" /> Jump to date</span>
          <input aria-label="Booking date" type="date" value={date}
            min={today} max={addDays(today, 30)} onChange={(event) => onChange(event.target.value)} />
        </label>
      </div>
      <DateSlider today={today} date={date} onChange={onChange} counts={counts} />
      {counts && <div className={styles.key}>
        <span data-load="many">Available</span><span data-load="few">1–3 starts</span><span data-load="none">No slots</span>
      </div>}
    </div>
  );
}
