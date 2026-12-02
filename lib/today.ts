// Today mode helpers (SPEC.md 8.4–8.6). No network.

import type { Activity, Day, Trip } from "./types";
import { toMinutes } from "./travel";

/** Today's day if the trip is on, otherwise Day 1. */
export function pickDayIndex(trip: Trip, todayISO: string): number {
  const i = trip.days.findIndex((d) => d.date === todayISO);
  return i >= 0 ? i : 0;
}

export function sortedStops(day: Day): Activity[] {
  return [...day.activities].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
}

/** The first stop not marked done, the one before it (where you are), and the one after. */
export function nextStop(day: Day, doneIds: string[]) {
  const stops = sortedStops(day);
  const i = stops.findIndex((a) => !doneIds.includes(a.id));
  if (i < 0) return { next: null, previous: stops[stops.length - 1] ?? null, after: null, index: stops.length, total: stops.length };
  return { next: stops[i], previous: stops[i - 1] ?? null, after: stops[i + 1] ?? null, index: i, total: stops.length };
}

export interface EmergencyNumber {
  label: string;
  number: string;
}

// Well-known national emergency numbers. Unknown countries get no list (we never guess).
const EMERGENCY: Record<string, EmergencyNumber[]> = {
  JP: [{ label: "Police", number: "110" }, { label: "Ambulance & fire", number: "119" }],
  KR: [{ label: "Police", number: "112" }, { label: "Ambulance & fire", number: "119" }],
  CN: [{ label: "Police", number: "110" }, { label: "Ambulance", number: "120" }],
  TW: [{ label: "Police", number: "110" }, { label: "Ambulance & fire", number: "119" }],
  HK: [{ label: "Emergency", number: "999" }],
  TH: [{ label: "Tourist police", number: "1155" }, { label: "Police", number: "191" }, { label: "Ambulance", number: "1669" }],
  VN: [{ label: "Police", number: "113" }, { label: "Ambulance", number: "115" }],
  ID: [{ label: "Emergency", number: "112" }, { label: "Police", number: "110" }, { label: "Ambulance", number: "118" }],
  PH: [{ label: "Emergency", number: "911" }],
  SG: [{ label: "Police", number: "999" }, { label: "Ambulance", number: "995" }],
  MY: [{ label: "Emergency", number: "999" }],
  GB: [{ label: "Emergency", number: "999" }],
  AU: [{ label: "Emergency", number: "000" }],
  NZ: [{ label: "Emergency", number: "111" }],
  US: [{ label: "Emergency", number: "911" }],
  CA: [{ label: "Emergency", number: "911" }],
  TR: [{ label: "Emergency", number: "112" }],
};
const EU_112 = ["AT", "BE", "CH", "CZ", "DE", "DK", "ES", "FI", "FR", "GR", "HU", "IE", "IS", "IT", "NL", "NO", "PL", "PT", "SE"];

export function emergencyNumbers(countryCode: string): EmergencyNumber[] {
  const cc = countryCode.toUpperCase();
  if (EMERGENCY[cc]) return EMERGENCY[cc];
  if (EU_112.includes(cc)) return [{ label: "Emergency", number: "112" }];
  return [];
}

// Voice for reading the local name aloud.
const SPEECH: Record<string, string> = {
  JP: "ja-JP", KR: "ko-KR", CN: "zh-CN", TW: "zh-TW", HK: "zh-HK", TH: "th-TH", VN: "vi-VN",
  ID: "id-ID", MY: "ms-MY", FR: "fr-FR", DE: "de-DE", IT: "it-IT", ES: "es-ES", TR: "tr-TR",
  PT: "pt-PT", NL: "nl-NL",
};

export function speechLang(countryCode: string): string {
  return SPEECH[countryCode.toUpperCase()] ?? "en-GB";
}

/** Official list of Malaysian missions abroad (link only, never invented phone numbers). */
export const MALAYSIAN_MISSIONS_URL = "https://www.kln.gov.my";
