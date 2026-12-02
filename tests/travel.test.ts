import { describe, expect, it } from "vitest";
import {
  addMinutes,
  fromMinutes,
  haversineKm,
  mapsLink,
  toMinutes,
  travelLeg,
} from "../lib/travel";

const sensoji = { lat: 35.7148, lon: 139.7967 };
const daikokuya = { lat: 35.7123, lon: 139.7953 };
const teamlab = { lat: 35.6491, lon: 139.7898 };
const roppongi = { lat: 35.6604, lon: 139.7292 };

describe("haversineKm", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(sensoji, sensoji)).toBe(0);
  });
  it("matches a known distance (KL to Tokyo ≈ 5,300 km)", () => {
    const kl = { lat: 3.139, lon: 101.6869 };
    const tokyo = { lat: 35.6762, lon: 139.6503 };
    expect(haversineKm(kl, tokyo)).toBeGreaterThan(5250);
    expect(haversineKm(kl, tokyo)).toBeLessThan(5400);
  });
});

describe("travelLeg", () => {
  it("walks short hops at relaxed speed (3.5 km/h)", () => {
    const leg = travelLeg(sensoji, daikokuya, "relaxed");
    expect(leg.mode).toBe("walk");
    expect(leg.minutes).toBe(Math.ceil((leg.km / 3.5) * 60));
  });
  it("walks faster at normal pace", () => {
    const relaxed = travelLeg(sensoji, daikokuya, "relaxed");
    const normal = travelLeg(sensoji, daikokuya, "normal");
    expect(normal.minutes).toBeLessThanOrEqual(relaxed.minutes);
  });
  it("uses transit over 1.2 km: 12 min + 3 min per km", () => {
    const leg = travelLeg(teamlab, roppongi, "relaxed");
    expect(leg.mode).toBe("transit");
    expect(leg.km).toBeGreaterThan(7);
    expect(leg.minutes).toBe(Math.ceil(12 + (leg.km / 20) * 60));
  });
});

describe("time helpers", () => {
  it("converts both ways", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(fromMinutes(570)).toBe("09:30");
    expect(addMinutes("23:30", 45)).toBe("24:15");
  });
});

describe("mapsLink", () => {
  it("builds a transit directions link", () => {
    const url = mapsLink(sensoji);
    expect(url).toContain("destination=35.7148%2C139.7967");
    expect(url).toContain("travelmode=transit");
    expect(url).not.toContain("origin=");
  });
});
