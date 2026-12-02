// Open-Meteo: city search + weather (SPEC.md 3.1 and 3.3). Free, no key.
// Every function returns null instead of throwing, so the app can fall back.

import type { HourWeather, WeatherData } from "../types";

const TIMEOUT_MS = 8000;
const cache = new Map<string, unknown>();

async function getJSON<T>(url: string): Promise<T | null> {
  if (cache.has(url)) return cache.get(url) as T;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const data = (await res.json()) as T;
    cache.set(url, data);
    return data;
  } catch {
    return null;
  }
}

export interface CityResult {
  name: string; // e.g. "Tokyo"
  country: string; // e.g. "Japan"
  countryCode: string; // "JP"
  lat: number;
  lon: number;
  timezone: string;
}

/**
 * "Tokyo, Japan" → coordinates and country. Tries the full text, then the part before the comma.
 * Japan first: when a name exists in several countries (e.g. "Nara"), a Japanese match wins,
 * unless the traveller named another country after a comma.
 */
export async function geocodeCity(query: string): Promise<CityResult | null> {
  const tries = [query.trim(), query.split(",")[0].trim()].filter((q, i, a) => q && a.indexOf(q) === i);
  for (const q of tries) {
    type Res = { results?: { name: string; country?: string; country_code?: string; latitude: number; longitude: number; timezone?: string }[] };
    const data = await getJSON<Res>(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=10&format=json`
    );
    const country = query.includes(",") ? query.split(",").pop()!.trim().toLowerCase() : "";
    const preferJapan = !country || country === "japan" || country === "jp";
    const results = data?.results ?? [];
    const named = country
      ? results.find((r) => r.country?.toLowerCase() === country || r.country_code?.toLowerCase() === country)
      : undefined;
    const hit = named || (preferJapan && results.find((r) => r.country_code === "JP")) || results[0];
    if (hit) {
      return {
        name: hit.name,
        country: hit.country ?? "",
        countryCode: (hit.country_code ?? "").toUpperCase(),
        lat: hit.latitude,
        lon: hit.longitude,
        timezone: hit.timezone ?? "auto",
      };
    }
  }
  return null;
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function minusOneYear(iso: string): string {
  const [y, m, d] = iso.split("-");
  // 29 Feb → 28 Feb
  return `${Number(y) - 1}-${m}-${m === "02" && d === "29" ? "28" : d}`;
}

function daysFromToday(iso: string): number {
  const today = new Date().toISOString().slice(0, 10);
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/**
 * Hourly weather for the trip. Within 16 days: real forecast.
 * Further away: the same dates last year ("Based on last year's weather").
 */
export async function getWeather(lat: number, lon: number, start: string, end: string): Promise<WeatherData | null> {
  type Hourly = {
    hourly?: { time: string[]; temperature_2m: (number | null)[]; precipitation_probability?: (number | null)[]; precipitation?: (number | null)[] };
  };

  if (daysFromToday(end) <= 15 && daysFromToday(start) >= 0) {
    const data = await getJSON<Hourly>(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,precipitation_probability&timezone=auto&start_date=${start}&end_date=${end}`
    );
    const h = data?.hourly;
    if (!h) return null;
    const hours: HourWeather[] = h.time.map((time, i) => ({
      time,
      tempC: h.temperature_2m[i] ?? 20,
      ...(h.precipitation_probability?.[i] != null ? { precipProb: h.precipitation_probability[i]! } : {}),
    }));
    return { source: "forecast", hours };
  }

  const lyStart = minusOneYear(start);
  const lyEnd = minusOneYear(end);
  const data = await getJSON<Hourly>(
    `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,precipitation&timezone=auto&start_date=${lyStart}&end_date=${lyEnd}`
  );
  const h = data?.hourly;
  if (!h) return null;
  // Re-label last year's hours with this trip's dates so the Health Check can match them.
  const offsetDays = Math.round((Date.parse(`${start}T00:00:00Z`) - Date.parse(`${lyStart}T00:00:00Z`)) / 86_400_000);
  const hours: HourWeather[] = h.time.map((time, i) => ({
    time: `${addDays(time.slice(0, 10), offsetDays)}${time.slice(10)}`,
    tempC: h.temperature_2m[i] ?? 20,
    ...(h.precipitation?.[i] != null ? { precipMm: h.precipitation[i]! } : {}),
  }));
  return { source: "last-year", hours };
}
