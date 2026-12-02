// Trip Health Check (SPEC.md section 5).
// Deterministic code, no AI: the same trip always gives the same report.

import OpeningHours from "opening_hours";
import type {
  Activity,
  Day,
  FixAction,
  HealthIssue,
  HealthReport,
  HourWeather,
  RuleId,
  Severity,
  Trip,
} from "./types";
import { clock, shortDate } from "./format";
import { fromMinutes, toMinutes, travelLeg } from "./travel";

export const PENALTY: Record<Severity, number> = { red: 12, orange: 6, yellow: 3 };
const SEVERITY_ORDER: Record<Severity, number> = { red: 0, orange: 1, yellow: 2 };

const REST_WINDOW = { from: 12 * 60, to: 15 * 60 };
const HEAT_WINDOW = { from: 11 * 60, to: 15 * 60 };
const HEAT_C = 33;
const TRANSFER_BUFFER = 10;

// ---------- small helpers ----------

const startMin = (a: Activity) => toMinutes(a.start);
const endMin = (a: Activity) => toMinutes(a.start) + a.durationMin;

function localDate(isoDate: string, minutes: number): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60);
}

function sorted(day: Day): Activity[] {
  return [...day.activities].sort((a, b) => startMin(a) - startMin(b));
}

/** Weather hours that overlap [from, to) minutes on a date. */
function hoursOverlapping(trip: Trip, date: string, from: number, to: number): HourWeather[] {
  if (!trip.weather) return [];
  const out: HourWeather[] = [];
  for (let h = Math.floor(from / 60); h * 60 < to && h < 24; h++) {
    const key = `${date}T${String(h).padStart(2, "0")}:00`;
    const hour = trip.weather.hours.find((x) => x.time === key);
    if (hour) out.push(hour);
  }
  return out;
}

/** Rain chance for an hour. "Last year" data has no probability, only mm. */
function rainPercent(h: HourWeather): number {
  if (h.precipProb !== undefined) {
    return h.precipMm !== undefined && h.precipMm > 0.5 ? Math.max(h.precipProb, 60) : h.precipProb;
  }
  return h.precipMm !== undefined && h.precipMm > 0.5 ? 100 : 0;
}

/** The activity a "drop" fix should remove: lowest priority, then the latest. */
export function dropCandidate(day: Day): Activity | undefined {
  return sorted(day)
    .filter((a) => a.kind !== "hotel" && a.kind !== "rest")
    .reduce<Activity | undefined>((worst, a) => {
      if (!worst) return a;
      if (a.priority > worst.priority) return a;
      if (a.priority === worst.priority && startMin(a) > startMin(worst)) return a;
      return worst;
    }, undefined);
}

const DEFAULT_REASON: Record<RuleId, string> = {
  CLOSED: "closed then",
  RAIN_OUTDOOR: "rain likely",
  TIGHT_TRANSFER: "more time to get there",
  HOLIDAY: "public holiday",
  OVERLOADED_DAY: "day was too full",
  NO_REST: "midday break",
  LATE_RETURN: "day ended too late",
  EARLY_START: "day started too early",
  HEAT: "too hot at midday",
};

function issue(
  rule: RuleId,
  severity: Severity,
  dayIndex: number,
  message: string,
  activityId?: string,
  fix?: FixAction,
  reason: string = DEFAULT_REASON[rule]
): HealthIssue {
  return {
    id: `${rule}-${dayIndex}${activityId ? `-${activityId}` : ""}`,
    rule,
    severity,
    dayIndex,
    message,
    reason,
    ...(activityId ? { activityId } : {}),
    ...(fix ? { fix } : {}),
  };
}

// ---------- rules ----------

function checkClosed(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  const out: HealthIssue[] = [];
  for (const a of day.activities) {
    const raw = a.place.openingHours;
    if (!raw) continue;
    let oh: OpeningHours;
    try {
      oh = new OpeningHours(raw, null, 0);
    } catch {
      continue; // unparseable (e.g. needs holiday data): skip, never guess
    }
    const from = localDate(day.date, startMin(a));
    const to = localDate(day.date, endMin(a));
    const openAtStart = oh.getState(from);
    const changesDuringVisit = oh.getNextChange(from, to) !== undefined;
    if (openAtStart && !changesDuringVisit) continue;

    const openToday = oh.getOpenIntervals(localDate(day.date, 0), localDate(day.date, 24 * 60));
    const message = openToday.length
      ? `${a.place.name} may be closed during your visit (${clock(a.start)}). Opening hours: ${raw}.`
      : `${a.place.name} is closed on ${shortDate(day.date)}.`;
    const reason = openToday.length ? "closed during the visit" : `closed on ${shortDate(day.date)}`;
    out.push(
      issue("CLOSED", "red", dayIndex, message, a.id, { type: "useAlt", activityId: a.id, kind: "closed" }, reason)
    );
  }
  return out;
}

function checkRain(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  const out: HealthIssue[] = [];
  for (const a of day.activities) {
    if (a.indoor) continue;
    const hours = hoursOverlapping(trip, day.date, startMin(a), endMin(a));
    if (!hours.length) continue;
    const worst = hours.reduce((w, h) => (rainPercent(h) > rainPercent(w) ? h : w));
    const pct = rainPercent(worst);
    if (pct < 40) continue;
    const severity: Severity = pct >= 60 ? "red" : "orange";
    const at = clock(worst.time.slice(11, 16));
    const chance = worst.precipProb !== undefined ? `${pct}% chance of rain` : "rain";
    out.push(
      issue(
        "RAIN_OUTDOOR",
        severity,
        dayIndex,
        `${chance} at ${at} during ${a.title} (outdoors).`,
        a.id,
        { type: "useAlt", activityId: a.id, kind: "rain" },
        worst.precipProb !== undefined ? `${pct}% rain at ${at}` : `rain at ${at}`
      )
    );
  }
  return out;
}

function checkTransfers(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  const out: HealthIssue[] = [];
  const list = sorted(day);
  const latestEnd = toMinutes(trip.prefs.latestEnd);
  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i];
    const b = list[i + 1];
    const leg = travelLeg(a.place, b.place, trip.prefs.pace);
    const gap = startMin(b) - endMin(a);
    if (gap >= leg.minutes + TRANSFER_BUFFER) continue;
    if (leg.km < 0.05 && gap >= 0) continue; // same place (e.g. rest in the lunch café): no travel needed

    const severity: Severity = gap < leg.minutes ? "red" : "orange";
    const newStart = Math.ceil((endMin(a) + leg.minutes + TRANSFER_BUFFER) / 5) * 5;
    let fix: FixAction;
    if (newStart + b.durationMin > latestEnd) {
      const drop = dropCandidate(day);
      fix = { type: "drop", activityId: drop?.id ?? b.id };
    } else {
      fix = { type: "shift", activityId: b.id, newStart: fromMinutes(newStart) };
    }
    const how = leg.mode === "walk" ? "walk" : "by train or taxi";
    out.push(
      issue(
        "TIGHT_TRANSFER",
        severity,
        dayIndex,
        `Only ${Math.max(gap, 0)} min to get from ${a.place.name} to ${b.place.name}, but it takes about ${leg.minutes} min ${how}.`,
        b.id,
        fix
      )
    );
  }
  return out;
}

function checkHoliday(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  const h = trip.holidays?.find((x) => x.date === day.date);
  if (!h) return [];
  return [
    issue("HOLIDAY", "orange", dayIndex, `${shortDate(day.date)} is a public holiday (${h.name}). Expect crowds; some places may close.`),
  ];
}

/** Estimated walking on a day: legs short enough to walk. */
export function walkingKm(trip: Trip, day: Day): number {
  const list = sorted(day);
  let km = 0;
  for (let i = 0; i < list.length - 1; i++) {
    const leg = travelLeg(list[i].place, list[i + 1].place, trip.prefs.pace);
    if (leg.mode === "walk") km += leg.km;
  }
  return km;
}

function checkOverloaded(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  const { maxActivitiesPerDay, maxWalkKmPerDay } = trip.prefs;
  const count = day.activities.filter((a) => a.kind !== "rest").length; // rest breaks aren't stops
  const km = walkingKm(trip, day);
  if (count <= maxActivitiesPerDay && km <= maxWalkKmPerDay) return [];
  const drop = dropCandidate(day);
  const reason =
    count > maxActivitiesPerDay
      ? `${count} stops planned (your limit is ${maxActivitiesPerDay})`
      : `about ${km.toFixed(1)} km of walking (your limit is ${maxWalkKmPerDay} km)`;
  return [
    issue(
      "OVERLOADED_DAY",
      "orange",
      dayIndex,
      `Day ${dayIndex + 1} is too full: ${reason}.`,
      undefined,
      drop ? { type: "drop", activityId: drop.id } : undefined
    ),
  ];
}

/** Free stretches inside the 12:00–15:00 window. */
function freeGaps(day: Day): { from: number; to: number }[] {
  const busy = day.activities
    .map((a) => ({ from: Math.max(startMin(a), REST_WINDOW.from), to: Math.min(endMin(a), REST_WINDOW.to) }))
    .filter((x) => x.to > x.from)
    .sort((a, b) => a.from - b.from);
  const gaps: { from: number; to: number }[] = [];
  let cursor = REST_WINDOW.from;
  for (const b of busy) {
    if (b.from > cursor) gaps.push({ from: cursor, to: b.from });
    cursor = Math.max(cursor, b.to);
  }
  if (cursor < REST_WINDOW.to) gaps.push({ from: cursor, to: REST_WINDOW.to });
  return gaps;
}

function checkNoRest(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  if (!trip.prefs.middayRest || !day.activities.length) return [];
  const hasRest = day.activities.some(
    (a) => a.kind === "rest" && startMin(a) < REST_WINDOW.to && endMin(a) > REST_WINDOW.from
  );
  if (hasRest) return [];
  const gaps = freeGaps(day);
  if (gaps.some((g) => g.to - g.from >= 60)) return [];
  const best = gaps.reduce<{ from: number; to: number } | undefined>(
    (b, g) => (!b || g.to - g.from > b.to - b.from ? g : b),
    undefined
  );
  return [
    issue("NO_REST", "yellow", dayIndex, `No midday break on Day ${dayIndex + 1} between 12:00 pm and 3:00 pm.`, undefined, {
      type: "insertRest",
      dayIndex,
      at: fromMinutes(best?.from ?? REST_WINDOW.from),
    }),
  ];
}

function checkLateReturn(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  const list = sorted(day);
  const last = list[list.length - 1];
  if (!last) return [];
  const latest = toMinutes(trip.prefs.latestEnd);
  const end = endMin(last);
  if (end <= latest) return [];
  const drop = dropCandidate(day);
  const fix: FixAction =
    drop && drop.id === last.id
      ? { type: "drop", activityId: last.id }
      : { type: "shift", activityId: last.id, newStart: fromMinutes(latest - last.durationMin) };
  return [
    issue(
      "LATE_RETURN",
      "yellow",
      dayIndex,
      `Day ${dayIndex + 1} ends at ${clock(fromMinutes(end))}, later than your ${clock(trip.prefs.latestEnd)} limit.`,
      last.id,
      fix
    ),
  ];
}

function checkEarlyStart(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  const first = sorted(day)[0];
  if (!first || startMin(first) >= toMinutes(trip.prefs.earliestStart)) return [];
  return [
    issue(
      "EARLY_START",
      "yellow",
      dayIndex,
      `Day ${dayIndex + 1} starts at ${clock(first.start)}, earlier than your ${clock(trip.prefs.earliestStart)} start.`,
      first.id,
      { type: "shift", activityId: first.id, newStart: trip.prefs.earliestStart }
    ),
  ];
}

function checkHeat(trip: Trip, day: Day, dayIndex: number): HealthIssue[] {
  const out: HealthIssue[] = [];
  for (const a of day.activities) {
    if (a.indoor) continue;
    const from = Math.max(startMin(a), HEAT_WINDOW.from);
    const to = Math.min(endMin(a), HEAT_WINDOW.to);
    if (to <= from) continue;
    const hot = hoursOverlapping(trip, day.date, from, to).filter((h) => h.tempC >= HEAT_C);
    if (!hot.length) continue;
    const peak = Math.round(Math.max(...hot.map((h) => h.tempC)));
    const fix: FixAction = a.planB?.rain
      ? { type: "useAlt", activityId: a.id, kind: "rain" }
      : { type: "shift", activityId: a.id, newStart: trip.prefs.earliestStart };
    out.push(issue("HEAT", "yellow", dayIndex, `Up to ${peak}°C during ${a.title}, outdoors in the midday heat.`, a.id, fix));
  }
  return out;
}

const RULES = [
  checkClosed,
  checkRain,
  checkTransfers,
  checkHoliday,
  checkOverloaded,
  checkNoRest,
  checkLateReturn,
  checkEarlyStart,
  checkHeat,
];

// ---------- public API ----------

export function scoreOf(issues: HealthIssue[]): number {
  return Math.max(0, 100 - issues.reduce((sum, i) => sum + PENALTY[i.severity], 0));
}

export function checkTrip(trip: Trip, checkedAt: string = new Date().toISOString()): HealthReport {
  const issues = trip.days
    .flatMap((day, i) => RULES.flatMap((rule) => rule(trip, day, i)))
    .sort(
      (a, b) =>
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.dayIndex - b.dayIndex || a.id.localeCompare(b.id)
    );
  return { score: scoreOf(issues), issues, checkedAt };
}

export type ScoreBand = "good" | "yellow" | "orange" | "red";

/** Colour band for the score ring: ≥85 green, 70–84 yellow, 50–69 orange, <50 red. */
export function scoreBand(score: number): ScoreBand {
  if (score >= 85) return "good";
  if (score >= 70) return "yellow";
  if (score >= 50) return "orange";
  return "red";
}
