const DAY = 86_400;

const pad = (n: number) => String(n).padStart(2, "0");

/** "Day 3, 14:05", counting from the day the playthrough started (Day 1). */
export function gameTime(t: number, start: number): string {
  const day = Math.floor(t / DAY) - Math.floor(start / DAY) + 1;
  const d = new Date(t * 1000);
  return `Day ${day}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function gameDays(start: number, end: number): number {
  return Math.floor(end / DAY) - Math.floor(start / DAY) + 1;
}
