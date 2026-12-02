// "Fix" and "Fix all" (SPEC.md section 5). Pure: each call returns a new trip plus
// a plain-English list of what changed, for the "What changed" panel.

import type { Activity, HealthIssue, PlanBKind, Severity, Trip } from "./types";
import { checkTrip } from "./health";
import { applyPlanB, cascade, cloneTrip, findActivity, sortDay } from "./planb";
import { clock } from "./format";
import { toMinutes } from "./travel";

export interface Change {
  dayIndex: number;
  text: string; // e.g. "Day 2: Yoyogi Park → Ota Memorial Museum (75% rain at 2:00 pm)"
  activityIds: string[]; // cards to highlight
}

export interface FixResult {
  trip: Trip;
  changes: Change[];
}

const REST_MINUTES = 45;
const SEVERITY_RANK: Record<Severity, number> = { red: 0, orange: 1, yellow: 2 };

/** Can this issue be fixed right now, with no network? */
export function canFix(trip: Trip, issue: HealthIssue): boolean {
  const f = issue.fix;
  if (!f) return false;
  if (f.type === "insertRest") return true;
  const found = findActivity(trip, f.activityId);
  if (!found) return false;
  if (f.type === "useAlt") return !!found.activity.planB?.[f.kind];
  return true;
}

export function restBreak(trip: Trip, dayIndex: number, at: string): Activity {
  const day = trip.days[dayIndex];
  const before = [...day.activities].reverse().find((a) => toMinutes(a.start) <= toMinutes(at));
  const near = before ?? day.activities[0];
  return {
    id: `rest-${dayIndex}-${at.replace(":", "")}`,
    title: "Rest break: sit down for a drink",
    kind: "rest",
    place: { ...near.place },
    start: at,
    durationMin: REST_MINUTES,
    indoor: true,
    priority: 2,
    description: `Take ${REST_MINUTES} minutes to rest your feet at a café near ${near.place.name}.`,
  };
}

export type Starts = Map<string, string>;
export const startsOf = (trip: Trip, dayIndex: number): Starts =>
  new Map(trip.days[dayIndex].activities.map((a) => [a.id, a.start]));

/** Stops (other than `except`) whose start time changed, e.g. pushed later by cascade(). */
export function movedSince(trip: Trip, dayIndex: number, before: Starts, except: string[]): Activity[] {
  return trip.days[dayIndex].activities.filter(
    (a) => !except.includes(a.id) && before.has(a.id) && before.get(a.id) !== a.start
  );
}

export function knockOn(moved: Activity[]): string {
  if (!moved.length) return "";
  if (moved.length === 1) return `; ${moved[0].title} now starts at ${clock(moved[0].start)}`;
  return `; ${moved.length} later stops moved back`;
}

/** Apply one issue's fix. Returns null when it can't be applied (e.g. no Plan B yet). */
export function applyFix(trip: Trip, issue: HealthIssue): FixResult | null {
  const f = issue.fix;
  if (!f || !canFix(trip, issue)) return null;
  const why = issue.reason ? ` (${issue.reason})` : "";
  const dayLabel = `Day ${issue.dayIndex + 1}`;

  if (f.type === "useAlt") {
    const swapped = applyPlanB(trip, f.activityId, f.kind);
    if (!swapped) return null;
    const { dayIndex } = findActivity(swapped.trip, swapped.to.id)!;
    const before = startsOf(swapped.trip, dayIndex);
    cascade(swapped.trip, dayIndex);
    const moved = movedSince(swapped.trip, dayIndex, before, [swapped.to.id]);
    return {
      trip: swapped.trip,
      changes: [
        {
          dayIndex,
          text: `Day ${dayIndex + 1}: ${swapped.from.title} → ${swapped.to.title}${why}${knockOn(moved)}`,
          activityIds: [swapped.to.id, ...moved.map((a) => a.id)],
        },
      ],
    };
  }

  const next = cloneTrip(trip);

  if (f.type === "insertRest") {
    const rest = restBreak(next, f.dayIndex, f.at);
    next.days[f.dayIndex].activities.push(rest);
    sortDay(next.days[f.dayIndex]);
    const before = startsOf(next, f.dayIndex);
    cascade(next, f.dayIndex);
    const moved = movedSince(next, f.dayIndex, before, [rest.id]);
    return {
      trip: next,
      changes: [
        {
          dayIndex: f.dayIndex,
          text: `Day ${f.dayIndex + 1}: added a ${REST_MINUTES}-min rest break at ${clock(rest.start)}${why}${knockOn(moved)}`,
          activityIds: [rest.id, ...moved.map((a) => a.id)],
        },
      ],
    };
  }

  const found = findActivity(next, f.activityId)!;
  const day = next.days[found.dayIndex];

  if (f.type === "drop") {
    day.activities.splice(found.index, 1);
    return {
      trip: next,
      changes: [{ dayIndex: found.dayIndex, text: `${dayLabel}: skipped ${found.activity.title}${why}`, activityIds: [] }],
    };
  }

  // shift
  found.activity.start = f.newStart;
  sortDay(day);
  const before = startsOf(next, found.dayIndex);
  cascade(next, found.dayIndex);
  const moved = movedSince(next, found.dayIndex, before, [found.activity.id]);
  return {
    trip: next,
    changes: [
      {
        dayIndex: found.dayIndex,
        text: `${dayLabel}: moved ${found.activity.title} to ${clock(found.activity.start)}${why}${knockOn(moved)}`,
        activityIds: [found.activity.id, ...moved.map((a) => a.id)],
      },
    ],
  };
}

const KIND_REASON: Record<PlanBKind, string> = {
  rain: "rain backup",
  closed: "closed backup",
  tired: "easier option",
  late: "running late",
};

/** The traveller picked a Plan B on a flipped card ("Use this instead"). */
export function chooseBackup(trip: Trip, activityId: string, kind: PlanBKind): FixResult | null {
  const swapped = applyPlanB(trip, activityId, kind);
  if (!swapped) return null;
  const { dayIndex } = findActivity(swapped.trip, swapped.to.id)!;
  const before = startsOf(swapped.trip, dayIndex);
  cascade(swapped.trip, dayIndex);
  const moved = movedSince(swapped.trip, dayIndex, before, [swapped.to.id]);
  return {
    trip: swapped.trip,
    changes: [
      {
        dayIndex,
        text: `Day ${dayIndex + 1}: ${swapped.from.title} → ${swapped.to.title} (${KIND_REASON[kind]})${knockOn(moved)}`,
        activityIds: [swapped.to.id, ...moved.map((a) => a.id)],
      },
    ],
  };
}

/**
 * Fix everything we can: red → orange → yellow, re-checking after every fix
 * (a fix can create or remove other issues). At most 3 passes.
 */
export function fixAll(trip: Trip, passes = 3): FixResult {
  let current = trip;
  const changes: Change[] = [];
  for (let pass = 0; pass < passes; pass++) {
    const planned = checkTrip(current, current.createdAt)
      .issues.filter((i) => canFix(current, i))
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
    if (!planned.length) break;
    let applied = 0;
    for (const p of planned) {
      // Re-check: an earlier fix may have solved or changed this issue.
      const live = checkTrip(current, current.createdAt).issues.find((i) => i.id === p.id);
      if (!live) continue;
      const result = applyFix(current, live);
      if (!result) continue;
      current = result.trip;
      changes.push(...result.changes);
      applied++;
    }
    if (!applied) break;
  }
  return { trip: current, changes };
}
