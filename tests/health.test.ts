import { describe, expect, it } from "vitest";
import { checkTrip, dropCandidate, scoreBand, scoreOf } from "../lib/health";
import { DEMO_TRIP } from "../lib/trips";
import { fromMinutes, travelLeg } from "../lib/travel";
import type { Activity, HealthIssue, HourWeather, Trip } from "../lib/types";

// ---------- tiny trip factory ----------
// Two places ~350 m apart in Asakusa (walkable), one ~6 km away in Roppongi.
const NEAR_A = { lat: 35.7148, lon: 139.7967 };
const NEAR_B = { lat: 35.7123, lon: 139.7953 };
const FAR = { lat: 35.6604, lon: 139.7292 };
const DATE = "2027-04-06"; // a Tuesday

let n = 0;
function act(start: string, durationMin: number, over: Partial<Activity> = {}, at = NEAR_A): Activity {
  n += 1;
  return {
    id: over.id ?? `a${n}`,
    title: over.title ?? `Stop ${n}`,
    kind: "sight",
    place: { name: over.title ?? `Place ${n}`, lat: at.lat, lon: at.lon, verified: true },
    start,
    durationMin,
    indoor: true,
    priority: 2,
    description: "",
    ...over,
  };
}

function trip(activities: Activity[], extra: Partial<Trip> = {}, prefs: Partial<Trip["prefs"]> = {}): Trip {
  return {
    id: "t",
    createdAt: "2027-01-01T00:00:00Z",
    prefs: {
      destination: "Tokyo",
      startDate: DATE,
      endDate: DATE,
      travellers: 1,
      pace: "relaxed",
      maxWalkKmPerDay: 6,
      maxActivitiesPerDay: 4,
      earliestStart: "09:00",
      latestEnd: "21:00",
      middayRest: false,
      diet: [],
      interests: [],
      outputLang: "en",
      ...prefs,
    },
    countryCode: "JP",
    centre: NEAR_A,
    days: [{ date: DATE, city: "Tokyo", activities }],
    ...extra,
  };
}

function weather(hours: Record<number, Partial<HourWeather>>, source: "forecast" | "last-year" = "forecast") {
  return {
    source,
    hours: Array.from({ length: 24 }, (_, h) => ({
      time: `${DATE}T${String(h).padStart(2, "0")}:00`,
      precipProb: source === "forecast" ? 0 : undefined,
      precipMm: 0,
      tempC: 20,
      ...hours[h],
    })),
  };
}

const rules = (t: Trip) => checkTrip(t, "fixed").issues.map((i) => i.rule);
const only = (t: Trip, rule: HealthIssue["rule"]) => checkTrip(t, "fixed").issues.filter((i) => i.rule === rule);

// ---------- tests ----------

describe("a clean day", () => {
  it("has no issues and scores 100", () => {
    const t = trip([act("10:00", 60), act("11:30", 60, {}, NEAR_B)]);
    expect(checkTrip(t).issues).toEqual([]);
    expect(checkTrip(t).score).toBe(100);
  });
});

describe("CLOSED", () => {
  it("flags a place closed on that weekday (red, useAlt closed)", () => {
    const t = trip([act("10:00", 60, { id: "m", place: { ...NEAR_A, name: "Museum", verified: true, openingHours: "We-Su 09:00-17:00" } })]);
    const [i] = only(t, "CLOSED");
    expect(i.severity).toBe("red");
    expect(i.fix).toEqual({ type: "useAlt", activityId: "m", kind: "closed" });
    expect(i.message).toContain("closed on Tue 6 Apr");
  });
  it("flags a visit that runs past closing time", () => {
    const t = trip([act("16:30", 60, { place: { ...NEAR_A, name: "Shop", verified: true, openingHours: "10:00-17:00" } })]);
    expect(only(t, "CLOSED")).toHaveLength(1);
  });
  it("passes when open for the whole visit", () => {
    const t = trip([act("10:00", 60, { place: { ...NEAR_A, name: "Shop", verified: true, openingHours: "Mo-Su 09:00-18:00" } })]);
    expect(only(t, "CLOSED")).toHaveLength(0);
  });
  it("skips hours it cannot parse instead of guessing", () => {
    const t = trip([act("10:00", 60, { place: { ...NEAR_A, name: "X", verified: true, openingHours: "whenever we feel like it" } })]);
    expect(only(t, "CLOSED")).toHaveLength(0);
  });
});

describe("RAIN_OUTDOOR", () => {
  const outdoor = (start = "14:00") => act(start, 90, { id: "park", indoor: false });
  it("is red at 60% or more", () => {
    const [i] = only(trip([outdoor()], { weather: weather({ 14: { precipProb: 75 } }) }), "RAIN_OUTDOOR");
    expect(i.severity).toBe("red");
    expect(i.fix).toEqual({ type: "useAlt", activityId: "park", kind: "rain" });
    expect(i.message).toContain("75%");
  });
  it("is orange at 40–59%", () => {
    const [i] = only(trip([outdoor()], { weather: weather({ 15: { precipProb: 45 } }) }), "RAIN_OUTDOOR");
    expect(i.severity).toBe("orange");
  });
  it("ignores indoor activities and light rain chances", () => {
    expect(rules(trip([act("14:00", 90)], { weather: weather({ 14: { precipProb: 90 } }) }))).not.toContain("RAIN_OUTDOOR");
    expect(rules(trip([outdoor()], { weather: weather({ 14: { precipProb: 30 } }) }))).not.toContain("RAIN_OUTDOOR");
  });
  it("uses rain mm (> 0.5) for last year's weather", () => {
    const t = trip([outdoor()], { weather: weather({ 14: { precipMm: 1.2 } }, "last-year") });
    expect(only(t, "RAIN_OUTDOOR")[0].severity).toBe("red");
  });
  it("does nothing without weather data", () => {
    expect(rules(trip([outdoor()]))).not.toContain("RAIN_OUTDOOR");
  });
});

describe("TIGHT_TRANSFER", () => {
  it("is red when the gap is shorter than the travel time, and shifts the next stop", () => {
    const t = trip([act("10:00", 60), act("11:15", 60, { id: "far" }, FAR)]);
    const [i] = only(t, "TIGHT_TRANSFER");
    expect(i.severity).toBe("red");
    expect(i.fix?.type).toBe("shift");
    if (i.fix?.type === "shift") expect(i.fix.newStart > "11:15").toBe(true);
  });
  it("is orange when it fits but without the 10-minute buffer", () => {
    // Gap = travel time + 5 min: enough, but less than the 10-minute buffer.
    const leg = travelLeg(NEAR_A, FAR, "relaxed");
    const t = trip([act("10:00", 60), act(fromMinutes(11 * 60 + leg.minutes + 5), 60, {}, FAR)]);
    expect(only(t, "TIGHT_TRANSFER")[0].severity).toBe("orange");
  });
  it("passes with enough time", () => {
    expect(rules(trip([act("10:00", 60), act("12:00", 60, {}, FAR)]))).not.toContain("TIGHT_TRANSFER");
  });
  it("drops the lowest-priority stop if shifting would pass the latest end", () => {
    const t = trip([act("19:00", 60, { priority: 1 }), act("20:05", 50, { id: "late", priority: 3 }, FAR)]);
    const [i] = only(t, "TIGHT_TRANSFER");
    expect(i.fix).toEqual({ type: "drop", activityId: "late" });
  });
});

describe("HOLIDAY", () => {
  it("is orange advice with no fix", () => {
    const t = trip([act("10:00", 60)], { holidays: [{ date: DATE, name: "Test Day", localName: "テスト" }] });
    const [i] = only(t, "HOLIDAY");
    expect(i.severity).toBe("orange");
    expect(i.fix).toBeUndefined();
  });
});

describe("OVERLOADED_DAY", () => {
  it("flags more stops than the limit and drops the lowest priority", () => {
    const acts = [
      act("09:00", 30, { priority: 1 }),
      act("10:00", 30, { id: "opt", priority: 3 }),
      act("11:00", 30),
      act("12:00", 30),
      act("13:00", 30),
    ];
    const [i] = only(trip(acts), "OVERLOADED_DAY");
    expect(i.severity).toBe("orange");
    expect(i.fix).toEqual({ type: "drop", activityId: "opt" });
  });
  it("flags too much walking", () => {
    const t = trip([act("10:00", 30), act("11:00", 30, {}, NEAR_B), act("12:00", 30)], {}, { maxWalkKmPerDay: 0.5 });
    expect(only(t, "OVERLOADED_DAY")[0].message).toContain("walking");
  });
});

describe("NO_REST", () => {
  const busyMidday = () => [act("12:00", 60), act("13:15", 60, {}, NEAR_B), act("14:30", 60)];
  it("is yellow with an insertRest fix when there's no 60-min gap from 12 to 3pm", () => {
    const [i] = only(trip(busyMidday(), {}, { middayRest: true }), "NO_REST");
    expect(i.severity).toBe("yellow");
    expect(i.fix?.type).toBe("insertRest");
  });
  it("passes with a 60-min gap or a rest activity", () => {
    expect(rules(trip([act("12:00", 60), act("14:00", 60)], {}, { middayRest: true }))).not.toContain("NO_REST");
    const withRest = [act("12:00", 60), act("13:00", 30, { kind: "rest" }), act("13:45", 60)];
    expect(rules(trip(withRest, {}, { middayRest: true }))).not.toContain("NO_REST");
  });
  it("is off when the traveller doesn't want a midday rest", () => {
    expect(rules(trip(busyMidday()))).not.toContain("NO_REST");
  });
});

describe("LATE_RETURN and EARLY_START", () => {
  it("flags a day ending after latestEnd", () => {
    const [i] = only(trip([act("20:30", 60, { priority: 3, id: "x" })]), "LATE_RETURN");
    expect(i.severity).toBe("yellow");
    expect(i.fix).toEqual({ type: "drop", activityId: "x" });
  });
  it("shifts a must-do last stop earlier instead of dropping it", () => {
    const [i] = only(trip([act("10:00", 60, { priority: 3 }), act("20:30", 60, { priority: 1, id: "y" })]), "LATE_RETURN");
    expect(i.fix).toEqual({ type: "shift", activityId: "y", newStart: "20:00" });
  });
  it("flags a day starting before earliestStart and shifts it", () => {
    const [i] = only(trip([act("08:00", 60, { id: "e" })]), "EARLY_START");
    expect(i.severity).toBe("yellow");
    expect(i.fix).toEqual({ type: "shift", activityId: "e", newStart: "09:00" });
  });
});

describe("HEAT", () => {
  it("flags outdoor stops at 33°C+ between 11am and 3pm", () => {
    const t = trip([act("12:00", 60, { indoor: false, id: "h" })], { weather: weather({ 12: { tempC: 34 } }) });
    const [i] = only(t, "HEAT");
    expect(i.severity).toBe("yellow");
    expect(i.fix).toEqual({ type: "shift", activityId: "h", newStart: "09:00" });
  });
  it("ignores mornings, indoor stops and cooler days", () => {
    expect(rules(trip([act("09:00", 60, { indoor: false })], { weather: weather({ 9: { tempC: 35 } }) }))).not.toContain("HEAT");
    expect(rules(trip([act("12:00", 60)], { weather: weather({ 12: { tempC: 35 } }) }))).not.toContain("HEAT");
    expect(rules(trip([act("12:00", 60, { indoor: false })], { weather: weather({ 12: { tempC: 31 } }) }))).not.toContain("HEAT");
  });
});

describe("score", () => {
  const fake = (severity: HealthIssue["severity"]): HealthIssue => ({ id: severity, rule: "HOLIDAY", severity, dayIndex: 0, message: "" });
  it("subtracts 12 / 6 / 3 and never goes below 0", () => {
    expect(scoreOf([])).toBe(100);
    expect(scoreOf([fake("red"), fake("orange"), fake("yellow")])).toBe(79);
    expect(scoreOf(Array.from({ length: 10 }, () => fake("red")))).toBe(0);
  });
  it("maps to colour bands", () => {
    expect(scoreBand(90)).toBe("good");
    expect(scoreBand(75)).toBe("yellow");
    expect(scoreBand(61)).toBe("orange");
    expect(scoreBand(40)).toBe("red");
  });
  it("dropCandidate picks the lowest priority, then the latest", () => {
    const day = { date: DATE, city: "T", activities: [act("09:00", 30, { id: "p3a", priority: 3 }), act("15:00", 30, { id: "p3b", priority: 3 }), act("12:00", 30, { priority: 1 })] };
    expect(dropCandidate(day)?.id).toBe("p3b");
  });
});

describe("demo trip", () => {
  const report = checkTrip(DEMO_TRIP, "fixed");
  it("finds exactly the five planted problems", () => {
    expect(report.issues.map((i) => `${i.rule}:${i.dayIndex}`)).toEqual([
      "CLOSED:0",
      "RAIN_OUTDOOR:1",
      "TIGHT_TRANSFER:2",
      "OVERLOADED_DAY:3",
      "NO_REST:4",
    ]);
    expect(report.score).toBe(61);
  });
  it("is deterministic", () => {
    expect(checkTrip(DEMO_TRIP, "fixed")).toEqual(report);
  });
  it("has the Plan Bs the fixes need", () => {
    const acts = DEMO_TRIP.days.flatMap((d) => d.activities);
    for (const i of report.issues) {
      if (i.fix?.type !== "useAlt") continue;
      const { activityId, kind } = i.fix;
      expect(acts.find((a) => a.id === activityId)?.planB?.[kind]).toBeTruthy();
    }
  });
});
