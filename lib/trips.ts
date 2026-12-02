// Where trips come from. For now only the seeded demo; real trips arrive in build step 7.

import demo from "@/data/demo-trip.json";
import type { Trip } from "./types";

export const DEMO_TRIP = demo as Trip;

export function getTrip(id: string): Trip | null {
  return id === DEMO_TRIP.id ? DEMO_TRIP : null;
}
