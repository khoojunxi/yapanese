// Chaos Simulator (SPEC.md section 7). Throw a problem at the plan and see it adapt.
// Pure functions: each returns a new trip plus a plain-English list of changes.

import type { Activity, PlanBKind, Trip } from "./types";
import { chooseBackup, knockOn, movedSince, restBreak, startsOf, type Change, type FixResult } from "./fix";
import { cascade, cloneTrip, findActivity, sortDay } from "./planb";
import { clock } from "./format";
import { fromMinutes, toMinutes } from "./travel";

export interface SimResult extends FixResult {
  label: string; // e.g. "Heavy rain on Day 2, 2:00 pm – 5:00 pm"
}

const DAY_END = 24 * 60;
const endOf = (a: Activity) => toMinutes(a.start) + a.durationMin;

function dayEnd(trip: Trip, dayIndex: number): number {
  return Math.max(0, ...trip.days[dayIndex].activities.map(endOf));
}

/**
 * Remove stops until the day ends by the traveller's latest time.
 * Lowest priority first (then the latest). Only drops stops with priority >=
 * `lowestDroppable`, except anything that would run past midnight.
 */
function dropUntilFits(trip: Trip, dayIndex: number, lowestDroppable: 1 | 2 | 3, reason: string): Change[] {
  const changes: Change[] = [];
  const day = trip.days[dayIndex];
  const latest = toMinutes(trip.prefs.latestEnd);
  for (;;) {
    const pastMidnight = day.activities.filter((a) => endOf(a) > DAY_END);
    let victim: Activity | undefined;
    if (pastMidnight.length) {
      victim = pastMidnight[pastMidnight.length - 1];
    } else if (dayEnd(trip, dayIndex) > latest) {
      victim = [...day.activities]
        .filter((a) => a.priority >= lowestDroppable)
        .sort((a, b) => b.priority - a.priority || toMinutes(b.start) - toMinutes(a.start))[0];
    }
    if (!victim) break;
    day.activities = day.activities.filter((a) => a.id !== victim.id);
    changes.push({ dayIndex, text: `Day ${dayIndex + 1}: skipped ${victim.title} (${reason})`, activityIds: [] });
  }
  return changes;
}

function shiftFrom(trip: Trip, dayIndex: number, fromMin: number, minutes: number): Activity[] {
  const moved = trip.days[dayIndex].activities.filter((a) => toMinutes(a.start) >= fromMin);
  for (const a of moved) a.start = fromMinutes(toMinutes(a.start) + minutes);
  sortDay(trip.days[dayIndex]);
  return moved;
}

// ---------- the five problems ----------

/** Rain: set those hours to 90% and swap every outdoor stop in them for its rain backup. */
export function simulateRain(trip: Trip, dayIndex: number, from: string, to: string): SimResult {
  let current = cloneTrip(trip);
  const day = current.days[dayIndex];
  const [fromMin, toMin] = [toMinutes(from), toMinutes(to)];

  current.weather ??= { source: "forecast", hours: [] };
  for (let h = Math.floor(fromMin / 60); h * 60 < toMin && h < 24; h++) {
    const time = `${day.date}T${String(h).padStart(2, "0")}:00`;
    let hour = current.weather.hours.find((x) => x.time === time);
    if (!hour) {
      hour = { time, tempC: 18 };
      current.weather.hours.push(hour);
    }
    hour.precipProb = 90;
    hour.precipMm = 3;
  }

  const label = `Heavy rain on Day ${dayIndex + 1}, ${clock(from)} – ${clock(to)}`;
  const changes: Change[] = [];
  const outdoorIds = day.activities
    .filter((a) => !a.indoor && toMinutes(a.start) < toMin && endOf(a) > fromMin)
    .map((a) => a.id);

  for (const id of outdoorIds) {
    const swapped = chooseBackup(current, id, "rain");
    if (swapped) {
      current = swapped.trip;
      changes.push(...swapped.changes);
    } else {
      const a = findActivity(current, id)!.activity;
      changes.push({
        dayIndex,
        text: `Day ${dayIndex + 1}: no indoor backup for ${a.title} yet. Bring an umbrella`,
        activityIds: [id],
      });
    }
  }
  if (!outdoorIds.length) {
    changes.push({ dayIndex, text: `Day ${dayIndex + 1}: nothing outdoors then, so no changes needed`, activityIds: [] });
  }
  return { trip: current, changes, label };
}

/** Flight delay: Day 1 starts later; drop what no longer fits, least important first. */
export function simulateFlightDelay(trip: Trip, hours: number): SimResult {
  const next = cloneTrip(trip);
  const moved = shiftFrom(next, 0, 0, hours * 60);
  const changes: Change[] = [
    {
      dayIndex: 0,
      text: `Day 1: everything moved ${hours} ${hours === 1 ? "hour" : "hours"} later`,
      activityIds: moved.map((a) => a.id),
    },
    ...dropUntilFits(next, 0, 2, "no time left after the delay"),
  ];
  return { trip: next, changes, label: `Flight delayed by ${hours} ${hours === 1 ? "hour" : "hours"}` };
}

/** Running late: push the rest of the day back; drop optional stops if needed. */
export function simulateRunningLate(trip: Trip, dayIndex: number, minutes: number, now: string): SimResult {
  const next = cloneTrip(trip);
  const moved = shiftFrom(next, dayIndex, toMinutes(now), minutes);
  const changes: Change[] = [];
  if (moved.length) {
    changes.push({
      dayIndex,
      text: `Day ${dayIndex + 1}: ${moved.length} ${moved.length === 1 ? "stop" : "stops"} moved ${minutes} min later`,
      activityIds: moved.map((a) => a.id),
    });
    changes.push(...dropUntilFits(next, dayIndex, 3, "optional, so you still finish on time"));
  } else {
    changes.push({ dayIndex, text: `Day ${dayIndex + 1}: nothing left after ${clock(now)}, so no changes needed`, activityIds: [] });
  }
  return { trip: next, changes, label: `Running ${minutes} min late on Day ${dayIndex + 1} from ${clock(now)}` };
}

/** I'm tired: easier option for the next stop, then cut the remaining optional stops. */
export function simulateTired(trip: Trip, dayIndex: number, now: string): SimResult {
  const label = `Tired on Day ${dayIndex + 1} at ${clock(now)}`;
  const upcoming = trip.days[dayIndex].activities.find((a) => toMinutes(a.start) >= toMinutes(now));
  if (!upcoming) {
    return {
      trip,
      changes: [{ dayIndex, text: `Day ${dayIndex + 1}: nothing left after ${clock(now)}. Time to rest!`, activityIds: [] }],
      label,
    };
  }

  let current: Trip;
  const changes: Change[] = [];
  let keepId: string;
  const swapped = upcoming.planB?.tired ? chooseBackup(trip, upcoming.id, "tired") : null;
  if (swapped) {
    current = swapped.trip;
    changes.push(...swapped.changes);
    keepId = current.days[dayIndex].activities.find((a) => a.replacedFrom === upcoming.id)!.id;
  } else {
    current = cloneTrip(trip);
    const rest = restBreak(current, dayIndex, upcoming.start);
    current.days[dayIndex].activities.push(rest);
    sortDay(current.days[dayIndex]);
    const before = startsOf(current, dayIndex);
    cascade(current, dayIndex);
    const moved = movedSince(current, dayIndex, before, [rest.id]);
    changes.push({
      dayIndex,
      text: `Day ${dayIndex + 1}: added a rest break at ${clock(rest.start)}${knockOn(moved)}`,
      activityIds: [rest.id, ...moved.map((a) => a.id)],
    });
    keepId = rest.id;
  }

  // Cut the remaining optional stops after the next one.
  const day = current.days[dayIndex];
  const keepStart = toMinutes(findActivity(current, keepId)!.activity.start);
  const cut = day.activities.filter((a) => a.id !== keepId && a.priority === 3 && toMinutes(a.start) > keepStart);
  day.activities = day.activities.filter((a) => !cut.includes(a));
  for (const a of cut) {
    changes.push({ dayIndex, text: `Day ${dayIndex + 1}: skipped ${a.title} (optional, to save energy)`, activityIds: [] });
  }
  return { trip: current, changes, label };
}

/** A place is closed today: use its closed backup, or the nearest other backup, or skip it. */
export function simulateClosed(trip: Trip, activityId: string): SimResult {
  const found = findActivity(trip, activityId);
  if (!found) return { trip, changes: [], label: "Place closed" };
  const { activity, dayIndex } = found;
  const label = `${activity.title} is closed`;
  const order: PlanBKind[] = ["closed", "rain", "tired"];
  for (const kind of order) {
    if (!activity.planB?.[kind]) continue;
    const swapped = chooseBackup(trip, activityId, kind);
    if (swapped) {
      const changes = swapped.changes.map((c) =>
        c.activityIds.includes(activityId) || c.text.includes(activity.title)
          ? { ...c, text: c.text.replace(/\([^)]*backup\)|\(easier option\)/, "(closed today)") }
          : c
      );
      return { trip: swapped.trip, changes, label };
    }
  }
  const next = cloneTrip(trip);
  next.days[dayIndex].activities = next.days[dayIndex].activities.filter((a) => a.id !== activityId);
  return {
    trip: next,
    changes: [{ dayIndex, text: `Day ${dayIndex + 1}: skipped ${activity.title} (closed today, no backup ready)`, activityIds: [] }],
    label,
  };
}
