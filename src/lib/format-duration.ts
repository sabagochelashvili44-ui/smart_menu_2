/** "45 წმ", "3 წთ 20 წმ", "1 სთ 5 წთ" — readable durations for owners. */
export function formatDuration(
  totalSeconds: number,
  units: { seconds: string; minutes: string; hours: string },
) {
  const secs = Math.max(0, Math.round(totalSeconds));
  if (secs < 60) return `${secs} ${units.seconds}`;
  const hours = Math.floor(secs / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const rest = secs % 60;
  if (hours > 0) {
    return minutes > 0
      ? `${hours} ${units.hours} ${minutes} ${units.minutes}`
      : `${hours} ${units.hours}`;
  }
  return rest > 0 && minutes < 10
    ? `${minutes} ${units.minutes} ${rest} ${units.seconds}`
    : `${minutes} ${units.minutes}`;
}
