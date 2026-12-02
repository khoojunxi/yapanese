// Nominatim / OpenStreetMap place lookup (SPEC.md 3.2). SERVER ONLY.
// Usage policy: max 1 request per second, a descriptive User-Agent, cache results.

import { haversineKm } from "../travel";

const USER_AGENT = "Yapanese/0.1 (student hackathon trip planner; ILMUcode Jom Bina 2026)";
const MIN_GAP_MS = 1100;
const cache = new Map<string, PlaceHit | null>();
let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;

export interface PlaceHit {
  lat: number;
  lon: number;
  localName?: string;
  localAddress?: string;
  openingHours?: string;
  osmId?: string;
}

/** Run requests one at a time, at least ~1 s apart, across all callers on this server. */
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCall + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    return fn();
  });
  queue = run.catch(() => undefined);
  return run;
}

type NominatimResult = {
  lat: string;
  lon: string;
  osm_type?: string;
  osm_id?: number;
  display_name?: string;
  namedetails?: Record<string, string>;
  extratags?: Record<string, string>;
};

/**
 * Find a place near a city. Returns null when not found, when the lookup fails, or when
 * the match is too far from the city to be the right place (then the caller keeps the
 * AI's rough coordinates and marks the place "not verified").
 */
export async function geocodePlace(
  name: string,
  city: string,
  near: { lat: number; lon: number },
  maxKm = 60
): Promise<PlaceHit | null> {
  const q = `${name}, ${city}`;
  const key = q.toLowerCase();
  if (cache.has(key)) return cache.get(key)!;

  const hit = await throttled(async () => {
    try {
      const url =
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}` +
        "&format=jsonv2&limit=1&namedetails=1&extratags=1&addressdetails=1";
      const res = await fetch(url, {
        // No Accept-Language: we want the address in the local language for the driver card.
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const [r] = (await res.json()) as NominatimResult[];
      if (!r) return null;
      const lat = Number(r.lat);
      const lon = Number(r.lon);
      if (!Number.isFinite(lat) || haversineKm({ lat, lon }, near) > maxKm) return null;
      return {
        lat,
        lon,
        localName: r.namedetails?.name,
        localAddress: r.display_name,
        openingHours: r.extratags?.opening_hours,
        osmId: r.osm_type && r.osm_id ? `${r.osm_type}/${r.osm_id}` : undefined,
      } satisfies PlaceHit;
    } catch {
      return null;
    }
  });
  cache.set(key, hit);
  return hit;
}
