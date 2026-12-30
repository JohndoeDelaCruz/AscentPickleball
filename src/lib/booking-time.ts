// Venue hours are local to Manila. The end of a day is 24, the next midnight.
export function halfHours(start: number, end: number) {
  return Array.from({ length: (end - start) * 2 }, (_, index) => start + index / 2);
}

export function bookingTime(date: string, hour: number) {
  return Date.parse(`${date}T00:00:00+08:00`) + hour * 3_600_000;
}
