import { describe, expect, it } from "vitest";
import {
  simulateClosed,
  simulateFlightDelay,
  simulateRain,
  simulateRunningLate,
  simulateTired,
} from "../lib/chaos";
import { checkTrip } from "../lib/health";
import { toMinutes } from "../lib/travel";
import { DEMO_TRIP } from "../lib/trips";

const titles = (t: typeof DEMO_TRIP, d: number) => t.days[d].activities.map((a) => a.title);
const ends = (t: typeof DEMO_TRIP, d: number) =>
  Math.max(...t.days[d].activities.map((a) => toMinutes(a.start) + a.durationMin));

describe("rain", () => {
  it("sets those hours to 90% and swaps outdoor stops for their rain backups", () => {
    const r = simulateRain(DEMO_TRIP, 0, "09:00", "12:00");
    expect(r.label).toBe("Heavy rain on Day 1, 9:00 am – 12:00 pm");
    const hour = r.trip.weather!.hours.find((h) => h.time === "2027-04-05T10:00")!;
    expect(hour.precipProb).toBe(90);
    expect(titles(r.trip, 0)).toContain("Asakusa Culture Tourist Information Center");
    expect(titles(r.trip, 0)).not.toContain("Senso-ji Temple and Nakamise Street");
    expect(r.changes[0].text).toContain("Senso-ji Temple and Nakamise Street →");
  });
  it("leaves no outdoor rain problem behind when every stop has a backup", () => {
    const r = simulateRain(DEMO_TRIP, 1, "09:00", "19:00");
    expect(checkTrip(r.trip).issues.filter((i) => i.rule === "RAIN_OUTDOOR" && i.dayIndex === 1)).toEqual([]);
  });
  it("says so when there's nothing outdoors", () => {
    const r = simulateRain(DEMO_TRIP, 3, "13:00", "17:00");
    expect(r.changes[0].text).toContain("nothing outdoors");
  });
  it("never changes the trip passed in", () => {
    const before = JSON.stringify(DEMO_TRIP);
    simulateRain(DEMO_TRIP, 1, "09:00", "19:00");
    simulateFlightDelay(DEMO_TRIP, 6);
    simulateTired(DEMO_TRIP, 2, "12:00");
    expect(JSON.stringify(DEMO_TRIP)).toBe(before);
  });
});

describe("flight delay", () => {
  it("moves Day 1 later and keeps it within the traveller's hours", () => {
    const r = simulateFlightDelay(DEMO_TRIP, 6);
    expect(r.trip.days[0].activities[0].start).toBe("15:30");
    expect(ends(r.trip, 0)).toBeLessThanOrEqual(toMinutes(DEMO_TRIP.prefs.latestEnd));
    expect(r.changes[0].text).toBe("Day 1: everything moved 6 hours later");
    expect(r.changes.some((c) => c.text.includes("skipped"))).toBe(true);
  });
  it("drops the least important stops first and keeps must-sees", () => {
    const r = simulateFlightDelay(DEMO_TRIP, 6);
    expect(titles(r.trip, 0)).toContain("Senso-ji Temple and Nakamise Street");
  });
});

describe("running late", () => {
  it("pushes the rest of the day back", () => {
    const r = simulateRunningLate(DEMO_TRIP, 2, 45, "12:00");
    const day = r.trip.days[2].activities;
    expect(day[0].start).toBe("10:00"); // before "now": unchanged
    expect(day[1].start).toBe("13:00");
    expect(r.changes[0].text).toBe("Day 3: 3 stops moved 45 min later");
  });
  it("drops optional stops if the day would end too late", () => {
    const r = simulateRunningLate(DEMO_TRIP, 3, 180, "13:00");
    expect(ends(r.trip, 3)).toBeLessThanOrEqual(toMinutes(DEMO_TRIP.prefs.latestEnd));
    expect(r.changes.some((c) => c.text.includes("skipped") && c.text.includes("optional"))).toBe(true);
  });
});

describe("I'm tired", () => {
  it("swaps the next stop for its tired option and cuts later optional stops", () => {
    const r = simulateTired(DEMO_TRIP, 3, "13:00");
    expect(r.changes[0].text).toContain("Window shopping at GINZA SIX → Rest in the GINZA SIX rooftop garden");
    expect(titles(r.trip, 3)).not.toContain("Tokyo Tower main deck");
    expect(titles(r.trip, 3)).toContain("One act at Kabuki-za Theatre"); // priority 2 stays
  });
  it("adds a rest break when the next stop has no tired option", () => {
    const r = simulateTired(DEMO_TRIP, 0, "09:00");
    expect(r.trip.days[0].activities.some((a) => a.kind === "rest")).toBe(true);
  });
});

describe("place closed", () => {
  it("uses the closed backup", () => {
    const r = simulateClosed(DEMO_TRIP, "d1a3");
    expect(r.changes[0].text).toContain("Tokyo National Museum → Tokyo Skytree & Sumida Aquarium (closed today)");
  });
  it("falls back to another backup when there is no closed one", () => {
    const r = simulateClosed(DEMO_TRIP, "d3a3");
    expect(r.changes[0].text).toContain("teamLab Planets digital art → Waterside café at LaLaport Toyosu (closed today)");
  });
});
