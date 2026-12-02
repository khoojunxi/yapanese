import { describe, expect, it } from "vitest";
import { emergencyNumbers, nextStop, pickDayIndex, speechLang } from "../lib/today";
import { DEMO_TRIP } from "../lib/trips";

describe("pickDayIndex", () => {
  it("uses today's day while the trip is on", () => {
    expect(pickDayIndex(DEMO_TRIP, "2027-04-07")).toBe(2);
  });
  it("falls back to Day 1 before (or after) the trip", () => {
    expect(pickDayIndex(DEMO_TRIP, "2026-12-02")).toBe(0);
  });
});

describe("nextStop", () => {
  const day = DEMO_TRIP.days[0];
  it("starts at the first stop", () => {
    const n = nextStop(day, []);
    expect(n.next?.id).toBe("d1a1");
    expect(n.previous).toBeNull();
    expect(n.after?.id).toBe("d1a2");
    expect(n.index).toBe(0);
    expect(n.total).toBe(4);
  });
  it("moves on as stops are done", () => {
    const n = nextStop(day, ["d1a1", "d1a2"]);
    expect(n.next?.id).toBe("d1a3");
    expect(n.previous?.id).toBe("d1a2");
  });
  it("is empty when everything is done", () => {
    const n = nextStop(day, day.activities.map((a) => a.id));
    expect(n.next).toBeNull();
    expect(n.index).toBe(4);
  });
});

describe("emergency info", () => {
  it("knows common destinations and never guesses", () => {
    expect(emergencyNumbers("JP").map((e) => e.number)).toEqual(["110", "119"]);
    expect(emergencyNumbers("fr")).toEqual([{ label: "Emergency", number: "112" }]);
    expect(emergencyNumbers("ZZ")).toEqual([]);
  });
  it("picks a voice for the local language", () => {
    expect(speechLang("JP")).toBe("ja-JP");
    expect(speechLang("ZZ")).toBe("en-GB");
  });
});
