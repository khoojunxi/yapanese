// Shared trip-planning helpers used by the wizard (browser) and the API routes (server).
// No secrets here.

import type { Lang, TripPrefs } from "./types";

export const PACE_DEFAULTS: Record<
  TripPrefs["pace"],
  Pick<TripPrefs, "maxWalkKmPerDay" | "maxActivitiesPerDay" | "earliestStart" | "latestEnd" | "middayRest">
> = {
  relaxed: { maxWalkKmPerDay: 6, maxActivitiesPerDay: 4, earliestStart: "09:00", latestEnd: "21:00", middayRest: true },
  normal: { maxWalkKmPerDay: 10, maxActivitiesPerDay: 5, earliestStart: "08:30", latestEnd: "21:30", middayRest: false },
  packed: { maxWalkKmPerDay: 15, maxActivitiesPerDay: 6, earliestStart: "08:00", latestEnd: "22:00", middayRest: false },
};

export const LANG_NAME: Record<Lang, string> = { en: "English", ms: "Bahasa Melayu", zh: "Simplified Chinese (中文)" };

export function tripDates(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (d <= last && out.length < 31) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Request body for POST /api/generate-day. */
export interface GenerateDayRequest {
  prefs: TripPrefs;
  dayIndex: number;
  totalDays: number;
  date: string;
  city: string;
  centre: { lat: number; lon: number };
  avoid?: string[]; // places already used on other days
  countryCode?: string; // e.g. "JP": Google answers with local names and addresses
}

/** Response from GET /api/context. */
export interface TripContext {
  city: { name: string; country: string; countryCode: string; lat: number; lon: number } | null;
  weather: import("./types").WeatherData | null;
  holidays: import("./types").Holiday[];
}
