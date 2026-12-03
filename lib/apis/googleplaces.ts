// Google Places API (New) Text Search: checks that each stop the AI suggests is a real place.
// SERVER ONLY: reads GOOGLE_MAPS_API_KEY. Never import this from a "use client" file.
// Any failure (no key, quota, not found, too far away) returns null, and the stop is shown
// as "Location not verified".

import { haversineKm } from "../travel";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
// Billing is by the most expensive field asked for; regularOpeningHours is what the
// Health Check needs to warn "closed on Monday".
const FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.regularOpeningHours",
].join(",");

// Ask Google for names and addresses in the local language, for the driver card.
const LOCAL_LANG: Record<string, string> = {
  JP: "ja", KR: "ko", CN: "zh-CN", TW: "zh-TW", HK: "zh-HK", TH: "th", VN: "vi",
  ID: "id", MY: "ms", FR: "fr", DE: "de", IT: "it", ES: "es",
};

export interface PlaceHit {
  lat: number;
  lon: number;
  localName?: string;
  localAddress?: string;
  openingHours?: string; // converted to OSM opening_hours syntax for the Health Check
  placeId?: string;
}

interface GPoint { day?: number; hour?: number; minute?: number }
interface GPeriod { open?: GPoint; close?: GPoint }
interface GPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  regularOpeningHours?: { periods?: GPeriod[] };
}

const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"]; // Google: 0 = Sunday
const hhmm = (p: GPoint) => `${String(p.hour ?? 0).padStart(2, "0")}:${String(p.minute ?? 0).padStart(2, "0")}`;

/**
 * Google opening periods → OSM opening_hours text, e.g. "Tu,We 09:30-17:00; Sa 10:00-18:00".
 * Exported for tests.
 */
export function periodsToOpeningHours(periods: GPeriod[] | undefined): string | undefined {
  if (!periods?.length) return undefined;
  // Always open: one period, opens Sunday 00:00, no close.
  if (periods.length === 1 && !periods[0].close && (periods[0].open?.day ?? 0) === 0 && !periods[0].open?.hour) {
    return "24/7";
  }
  const byDay = new Map<number, string[]>();
  for (const p of periods) {
    if (!p.open || p.open.day === undefined || !p.close) continue;
    let close = hhmm(p.close);
    if (close === "00:00") close = "24:00"; // closes at midnight
    const list = byDay.get(p.open.day) ?? [];
    list.push(`${hhmm(p.open)}-${close}`);
    byDay.set(p.open.day, list);
  }
  if (!byDay.size) return undefined;
  // Group days that share the same hours.
  const groups = new Map<string, number[]>();
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const hours = byDay.get(d);
    if (!hours) continue;
    const key = hours.join(",");
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  return [...groups.entries()].map(([hours, days]) => `${days.map((d) => DAYS[d]).join(",")} ${hours}`).join("; ");
}

const cache = new Map<string, PlaceHit | null>();

/** Why the last lookup failed, for troubleshooting (never includes the key). */
export let lastGoogleStatus = "not used yet";

export function hasGoogleKey(): boolean {
  return !!process.env.GOOGLE_MAPS_API_KEY;
}

/** Find a named place near a city. */
export async function findPlace(
  name: string,
  city: string,
  near: { lat: number; lon: number },
  countryCode = "",
  maxKm = 60
): Promise<PlaceHit | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) {
    lastGoogleStatus = "no key on the server (GOOGLE_MAPS_API_KEY)";
    return null;
  }
  const query = `${name}, ${city}`;
  const cacheKey = `${query}|${countryCode}`.toLowerCase();
  if (cache.has(cacheKey)) return cache.get(cacheKey)!;

  let hit: PlaceHit | null = null;
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
      body: JSON.stringify({
        textQuery: query,
        languageCode: LOCAL_LANG[countryCode.toUpperCase()] ?? "en",
        ...(countryCode ? { regionCode: countryCode.toUpperCase() } : {}),
        locationBias: { circle: { center: { latitude: near.lat, longitude: near.lon }, radius: 50000 } },
        pageSize: 1,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      lastGoogleStatus = "ok";
      const data = (await res.json()) as { places?: GPlace[] };
      const p = data.places?.[0];
      const lat = p?.location?.latitude;
      const lon = p?.location?.longitude;
      if (p && typeof lat === "number" && typeof lon === "number" && haversineKm({ lat, lon }, near) <= maxKm) {
        hit = {
          lat,
          lon,
          ...(p.displayName?.text ? { localName: p.displayName.text } : {}),
          ...(p.formattedAddress ? { localAddress: p.formattedAddress } : {}),
          ...(periodsToOpeningHours(p.regularOpeningHours?.periods)
            ? { openingHours: periodsToOpeningHours(p.regularOpeningHours?.periods) }
            : {}),
          ...(p.id ? { placeId: p.id } : {}),
        };
      }
    } else {
      // Don't cache failures like quota or a bad key, so a fixed key works straight away.
      const detail = (await res.json().catch(() => null)) as { error?: { status?: string; message?: string } } | null;
      lastGoogleStatus = `Google said HTTP ${res.status} ${detail?.error?.status ?? ""}: ${(detail?.error?.message ?? "").slice(0, 200)}`;
      console.warn(`Google Places: ${lastGoogleStatus}`);
      return null;
    }
  } catch {
    lastGoogleStatus = "could not reach Google (network/timeout)";
    return null;
  }
  cache.set(cacheKey, hit);
  return hit;
}
