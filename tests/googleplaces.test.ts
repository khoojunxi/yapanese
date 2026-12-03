import { describe, expect, it } from "vitest";
import OpeningHours from "opening_hours";
import { periodsToOpeningHours } from "../lib/apis/googleplaces";

const p = (day: number, open: string, close: string, closeDay = day) => {
  const [oh, om] = open.split(":").map(Number);
  const [ch, cm] = close.split(":").map(Number);
  return { open: { day, hour: oh, minute: om }, close: { day: closeDay, hour: ch, minute: cm } };
};

describe("periodsToOpeningHours (Google → opening_hours text)", () => {
  it("groups days with the same hours, Monday first", () => {
    // Closed Monday, like Tokyo National Museum.
    const periods = [2, 3, 4, 5, 6, 0].map((d) => p(d, "09:30", "17:00"));
    expect(periodsToOpeningHours(periods)).toBe("Tu,We,Th,Fr,Sa,Su 09:30-17:00");
  });
  it("keeps split hours on the same day", () => {
    const periods = [p(1, "11:00", "14:00"), p(1, "17:00", "22:00")];
    expect(periodsToOpeningHours(periods)).toBe("Mo 11:00-14:00,17:00-22:00");
  });
  it("handles always-open places and midnight closing", () => {
    expect(periodsToOpeningHours([{ open: { day: 0, hour: 0, minute: 0 } }])).toBe("24/7");
    expect(periodsToOpeningHours([p(5, "18:00", "00:00", 6)])).toBe("Fr 18:00-24:00");
  });
  it("returns nothing when Google has no hours", () => {
    expect(periodsToOpeningHours(undefined)).toBeUndefined();
    expect(periodsToOpeningHours([])).toBeUndefined();
  });
  it("produces text the Health Check can read", () => {
    const text = periodsToOpeningHours([2, 3, 4, 5, 6, 0].map((d) => p(d, "09:30", "17:00")))!;
    const oh = new OpeningHours(text, null, 0);
    expect(oh.getState(new Date(2027, 3, 5, 10, 0))).toBe(false); // a Monday
    expect(oh.getState(new Date(2027, 3, 6, 10, 0))).toBe(true); // a Tuesday
  });
});
