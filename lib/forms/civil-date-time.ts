/** Civil minute values only. Bounds are inclusive; no timezone conversion or inferred fact. */
export function isCivilDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y,m,d] = value.split("-").map(Number);
  if (y < 1 || m < 1 || m > 12 || d < 1) return false;
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  return d <= [31,leap ? 29 : 28,31,30,31,30,31,31,30,31,30,31][m-1];
}
export function isCivilMinute(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}
export function splitCivilDraft(value: string): {date: string; time: string} {
  const [date = "", time = "", ...rest] = value.split("T");
  return {date: isCivilDate(date) ? date : "", time: rest.length ? "" : time};
}
export function completeCivilDateTime(date: string, time: string, min?: string, max?: string): string {
  if (!isCivilDate(date) || !isCivilMinute(time)) return "";
  const bound = (value: string | undefined, upper: boolean): string | null => {
    if (value === undefined) return null;
    if (isCivilDate(value)) return value + (upper ? "T23:59" : "T00:00");
    const p = splitCivilDraft(value);
    return isCivilDate(p.date) && isCivilMinute(p.time) && value === p.date + "T" + p.time ? value : "";
  };
  const lo = bound(min,false), hi = bound(max,true);
  if (lo === "" || hi === "" || (lo !== null && hi !== null && lo > hi)) return "";
  const value = date + "T" + time;
  return (lo === null || value >= lo) && (hi === null || value <= hi) ? value : "";
}
