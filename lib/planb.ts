// Plan B engine (SPEC.md section 6). Pure functions: they return a new trip and never
// change the one passed in.

import type { Activity, Day, PlanBKind, Trip } from "./types";
import { fromMinutes, toMinutes, travelLeg } from "./travel";

const BUFFER = 10;

export function cloneTrip(trip: Trip): Trip {
  return structuredClone(trip);
}

export function sortDay(day: Day): void {
  day.activities.sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
}

export function findActivity(trip: Trip, id: string): { dayIndex: number; index: number; activity: Activity } | null {
  for (let d = 0; d < trip.days.length; d++) {
    const index = trip.days[d].activities.findIndex((a) => a.id === id);
    if (index >= 0) return { dayIndex: d, index, activity: trip.days[d].activities[index] };
  }
  return null;
}

/**
 * Push stops after `fromIndex` later where needed so each one leaves enough time to
 * travel from the stop before it (travel + 10 min, rounded up to 5 min).
 * Never moves anything earlier.
 */
export function cascade(trip: Trip, dayIndex: number, fromIndex = 0): void {
  const day = trip.days[dayIndex];
  sortDay(day);
  for (let i = Math.max(1, fromIndex); i < day.activities.length; i++) {
    const prev = day.activities[i - 1];
    const cur = day.activities[i];
    const leg = travelLeg(prev.place, cur.place, trip.prefs.pace);
    const samePlace = leg.km < 0.05; // e.g. a rest break in the café where you had lunch
    const earliest = Math.ceil((toMinutes(prev.start) + prev.durationMin + (samePlace ? 0 : leg.minutes + BUFFER)) / 5) * 5;
    if (toMinutes(cur.start) < earliest) cur.start = fromMinutes(earliest);
  }
}

/**
 * Swap an activity for its Plan B. Keeps the start time, records `replacedFrom`,
 * re-sorts the day. Returns null if that Plan B doesn't exist yet.
 */
export function applyPlanB(trip: Trip, activityId: string, kind: PlanBKind): { trip: Trip; from: Activity; to: Activity } | null {
  const next = cloneTrip(trip);
  const found = findActivity(next, activityId);
  const alt = found?.activity.planB?.[kind];
  if (!found || !alt) return null;
  const { activity: from, dayIndex, index } = found;
  const to: Activity = {
    ...structuredClone(alt),
    id: alt.id && alt.id !== from.id ? alt.id : `${from.id}-${kind}`,
    start: from.start,
    replacedFrom: from.id,
  };
  next.days[dayIndex].activities[index] = to;
  sortDay(next.days[dayIndex]);
  return { trip: next, from, to };
}
