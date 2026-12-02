import { describe, expect, it } from "vitest";
import { applyFix, canFix, chooseBackup, fixAll } from "../lib/fix";
import { checkTrip } from "../lib/health";
import { applyPlanB, cascade } from "../lib/planb";
import { DEMO_TRIP } from "../lib/trips";
import type { HealthIssue } from "../lib/types";

const issues = () => checkTrip(DEMO_TRIP, "fixed").issues;
const byRule = (rule: HealthIssue["rule"]) => issues().find((i) => i.rule === rule)!;

describe("applyPlanB", () => {
  it("swaps in the backup at the same start time and remembers the original", () => {
    const r = applyPlanB(DEMO_TRIP, "d2a3", "rain")!;
    const day = r.trip.days[1];
    const swapped = day.activities.find((a) => a.id === r.to.id)!;
    expect(swapped.title).toBe("Ota Memorial Museum of Art");
    expect(swapped.start).toBe("14:00");
    expect(swapped.replacedFrom).toBe("d2a3");
    expect(day.activities.some((a) => a.id === "d2a3")).toBe(false);
  });
  it("returns null when there is no such backup", () => {
    expect(applyPlanB(DEMO_TRIP, "d3a3", "rain")).toBeNull();
  });
  it("never changes the trip passed in", () => {
    const before = JSON.stringify(DEMO_TRIP);
    applyPlanB(DEMO_TRIP, "d1a3", "closed");
    fixAll(DEMO_TRIP);
    expect(JSON.stringify(DEMO_TRIP)).toBe(before);
  });
});

describe("cascade", () => {
  it("only pushes stops later, never earlier", () => {
    const t = structuredClone(DEMO_TRIP);
    const startsBefore = t.days[2].activities.map((a) => a.start);
    cascade(t, 2);
    t.days[2].activities.forEach((a, i) => expect(a.start >= startsBefore[i]).toBe(true));
  });
});

describe("applyFix", () => {
  it("fixes CLOSED with the closed-day backup", () => {
    const r = applyFix(DEMO_TRIP, byRule("CLOSED"))!;
    expect(r.changes[0].text).toContain("Tokyo National Museum → Tokyo Skytree");
    expect(r.changes[0].text).toContain("closed on Mon 5 Apr");
    expect(checkTrip(r.trip).issues.some((i) => i.rule === "CLOSED")).toBe(false);
  });
  it("fixes rain with the rain backup and says why", () => {
    const r = applyFix(DEMO_TRIP, byRule("RAIN_OUTDOOR"))!;
    expect(r.changes[0].text).toBe(
      "Day 2: Picnic and stroll in Yoyogi Park → Ota Memorial Museum of Art (75% rain at 2:00 pm)"
    );
  });
  it("fixes a tight transfer by moving the next stop later", () => {
    const r = applyFix(DEMO_TRIP, byRule("TIGHT_TRANSFER"))!;
    expect(r.changes[0].text).toContain("moved Night view from Tokyo City View to 5:45 pm");
    expect(checkTrip(r.trip).issues.some((i) => i.rule === "TIGHT_TRANSFER")).toBe(false);
  });
  it("fixes an overloaded day by skipping the least important stop", () => {
    const r = applyFix(DEMO_TRIP, byRule("OVERLOADED_DAY"))!;
    expect(r.changes[0].text).toContain("skipped Tokyo Tower");
    expect(r.trip.days[3].activities).toHaveLength(5);
  });
  it("fixes no-rest by adding a rest break and pushing later stops back", () => {
    const r = applyFix(DEMO_TRIP, byRule("NO_REST"))!;
    const day = r.trip.days[4];
    expect(day.activities.some((a) => a.kind === "rest")).toBe(true);
    const after = checkTrip(r.trip).issues.filter((i) => i.dayIndex === 4);
    expect(after).toEqual([]);
  });
  it("won't fix what it can't (no backup yet)", () => {
    const fake: HealthIssue = {
      id: "x",
      rule: "RAIN_OUTDOOR",
      severity: "red",
      dayIndex: 2,
      message: "",
      fix: { type: "useAlt", activityId: "d3a3", kind: "rain" },
    };
    expect(canFix(DEMO_TRIP, fake)).toBe(false);
    expect(applyFix(DEMO_TRIP, fake)).toBeNull();
  });
});

describe("chooseBackup (Plan B card flip)", () => {
  it("every demo stop has at least one backup to flip to", () => {
    for (const d of DEMO_TRIP.days) {
      for (const a of d.activities) expect(Object.keys(a.planB ?? {}).length, a.id).toBeGreaterThan(0);
    }
  });
  it("swaps in the chosen backup and says why", () => {
    const r = chooseBackup(DEMO_TRIP, "d4a6", "tired")!;
    expect(r.changes[0].text).toBe("Day 4: Tokyo Tower main deck → See Tokyo Tower from Shiba Park (easier option)");
    const swapped = r.trip.days[3].activities.find((a) => a.replacedFrom === "d4a6")!;
    expect(swapped.start).toBe("17:30");
  });
  it("pushes later stops back if the backup is longer", () => {
    // Skytree (120 min) replaces the museum; the pond walk after it must still be reachable.
    const r = chooseBackup(DEMO_TRIP, "d1a3", "closed")!;
    expect(checkTrip(r.trip).issues.filter((i) => i.dayIndex === 0)).toEqual([]);
    expect(r.changes[0].text).toContain("Evening walk around Shinobazu Pond now starts at 4:40 pm");
  });
  it("returns null for a backup that doesn't exist", () => {
    expect(chooseBackup(DEMO_TRIP, "d3a3", "rain")).toBeNull();
  });
});

describe("fixAll on the demo", () => {
  const result = fixAll(DEMO_TRIP);
  const after = checkTrip(result.trip, "fixed");
  it("raises the score from 61 to 90 or more (SPEC.md acceptance)", () => {
    expect(checkTrip(DEMO_TRIP).score).toBe(61);
    expect(after.score).toBeGreaterThanOrEqual(90);
  });
  it("lists every change, red problems first", () => {
    expect(result.changes.length).toBeGreaterThanOrEqual(5);
    expect(result.changes[0].text).toContain("Tokyo National Museum →");
    expect(result.changes[1].text).toContain("Yoyogi Park →");
  });
  it("keeps every day within the traveller's hours", () => {
    for (const d of result.trip.days) {
      for (const a of d.activities) expect(a.start >= DEMO_TRIP.prefs.earliestStart).toBe(true);
    }
    expect(after.issues.some((i) => i.rule === "LATE_RETURN")).toBe(false);
  });
  it("is deterministic", () => {
    expect(fixAll(DEMO_TRIP)).toEqual(result);
  });
});
