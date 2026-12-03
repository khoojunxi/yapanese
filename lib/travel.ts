// Travel-time heuristic and time helpers (SPEC.md section 3.6). No API calls.

import type { TripPrefs } from "./types";

type Point = { lat: number; lon: number };

const ROAD_FACTOR = 1.3;
const WALK_LIMIT_KM = 1.2;

/** Straight-line distance in km. */
export function haversineKm(a: Point, b: Point): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface Leg {
  km: number; // estimated road distance
  minutes: number; // rounded up
  mode: "walk" | "transit";
}

/** Estimated trip between two places. Always shown to the user as an estimate. */
export function travelLeg(a: Point, b: Point, pace: TripPrefs["pace"]): Leg {
  const km = haversineKm(a, b) * ROAD_FACTOR;
  const walkSpeed = pace === "relaxed" ? 3.5 : 4.5; // km/h
  if (km <= WALK_LIMIT_KM) {
    return { km, minutes: Math.ceil((km / walkSpeed) * 60), mode: "walk" };
  }
  return { km, minutes: Math.ceil(12 + (km / 20) * 60), mode: "transit" };
}

/** "09:30" → 570 */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** 570 → "09:30" */
export function fromMinutes(total: number): string {
  const t = Math.max(0, Math.round(total));
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function addMinutes(hhmm: string, minutes: number): string {
  return fromMinutes(toMinutes(hhmm) + minutes);
}

type MapsTarget = Point & { name?: string; verified?: boolean; placeId?: string };

/**
 * Google Maps directions from the phone's current location.
 * - Google-verified place: opens that exact place (by its place id).
 * - Not verified: searches by name + city, because our coordinates are only the AI's guess.
 * - Otherwise: the coordinates.
 */
export function mapsLink(to: MapsTarget, city?: string): string {
  const params = new URLSearchParams({ api: "1", travelmode: "transit" });
  if (to.placeId && to.name) {
    params.set("destination", to.name);
    params.set("destination_place_id", to.placeId);
  } else if (to.verified === false && to.name) {
    params.set("destination", city ? `${to.name}, ${city}` : to.name);
  } else {
    params.set("destination", `${to.lat},${to.lon}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
