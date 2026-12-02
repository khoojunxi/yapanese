// Small display helpers. Manual formatting so server and browser always agree.

import type { HourWeather, Trip } from "./types";
import { addMinutes, toMinutes } from "./travel";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { y, m, d, weekday };
}

/** "2027-04-05" → "Mon 5 Apr" */
export function shortDate(iso: string): string {
  const { m, d, weekday } = parts(iso);
  return `${WEEKDAYS[weekday]} ${d} ${MONTHS[m - 1]}`;
}

/** "Mon 5 – Fri 9 Apr 2027" */
export function dateRange(start: string, end: string): string {
  if (start === end) return `${shortDate(start)} ${parts(start).y}`;
  const a = parts(start);
  const b = parts(end);
  const left = a.m === b.m && a.y === b.y ? `${WEEKDAYS[a.weekday]} ${a.d}` : shortDate(start);
  return `${left} – ${shortDate(end)} ${b.y}`;
}

/** "14:30" → "2:30 pm" */
export function clock(hhmm: string): string {
  const total = toMinutes(hhmm) % (24 * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h < 12 ? "am" : "pm";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function timeRange(start: string, durationMin: number): string {
  return `${clock(start)} – ${clock(addMinutes(start, durationMin))}`;
}

export function duration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} hr ${m} min` : h === 1 ? "1 hour" : `${h} hours`;
}

/** Weather for the hour an activity starts. */
export function weatherAt(trip: Trip, date: string, hhmm: string): HourWeather | undefined {
  const key = `${date}T${hhmm.slice(0, 2)}:00`;
  return trip.weather?.hours.find((h) => h.time === key);
}

export function rainChance(h: HourWeather | undefined): number | undefined {
  if (!h) return undefined;
  if (h.precipProb !== undefined) return h.precipProb;
  return h.precipMm !== undefined ? (h.precipMm > 0.5 ? 80 : 10) : undefined;
}

export function weatherIcon(h: HourWeather | undefined): string {
  const r = rainChance(h);
  if (r === undefined) return "🌤️";
  if (r >= 60) return "🌧️";
  if (r >= 40) return "🌦️";
  if (r >= 20) return "⛅";
  return "☀️";
}

/** Daytime summary for one day: warmest temperature and the rainiest hour. */
export function daySummary(trip: Trip, date: string) {
  const hours = (trip.weather?.hours ?? []).filter((h) => {
    if (!h.time.startsWith(date)) return false;
    const hr = Number(h.time.slice(11, 13));
    return hr >= 8 && hr <= 21;
  });
  if (!hours.length) return null;
  const maxTemp = Math.max(...hours.map((h) => h.tempC));
  let wettest = hours[0];
  for (const h of hours) if ((rainChance(h) ?? 0) > (rainChance(wettest) ?? 0)) wettest = h;
  return {
    maxTemp: Math.round(maxTemp),
    rain: rainChance(wettest) ?? 0,
    rainAt: clock(wettest.time.slice(11, 16)),
    icon: weatherIcon(wettest),
  };
}
