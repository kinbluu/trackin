const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function currentMonth(): string {
  const now = new Date();
  return monthKeyOf(now.getFullYear(), now.getMonth() + 1);
}

export function monthKeyOf(year: number, month: number): string {
  return year + "-" + String(month).padStart(2, "0");
}

export function monthLabel(key: string, short = false): string {
  const [year, month] = key.split("-").map(Number);
  const name = short ? MONTHS_SHORT[month - 1] : MONTHS[month - 1];
  return name + " " + year;
}

export function shiftMonth(key: string, delta: number): string {
  const [year, month] = key.split("-").map(Number);
  const index = year * 12 + (month - 1) + delta;
  return monthKeyOf(Math.floor(index / 12), (index % 12) + 1);
}

export function daysInMonth(key: string): number {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month, 0).getDate();
}

export function daysElapsed(key: string): number {
  const today = new Date();
  const currentKey = monthKeyOf(today.getFullYear(), today.getMonth() + 1);
  if (key === currentKey) return today.getDate();
  return daysInMonth(key);
}

export function dayLabel(date: string): string {
  const today = todayKey();
  if (date === today) return "Hari ini";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date === todayKeyOf(yesterday)) return "Kemarin";
  const [, month, day] = date.split("-").map(Number);
  return day + " " + MONTHS_SHORT[month - 1];
}

export function todayKey(): string {
  return todayKeyOf(new Date());
}

function todayKeyOf(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    date.getFullYear() +
    "-" +
    pad(date.getMonth() + 1) +
    "-" +
    pad(date.getDate())
  );
}
