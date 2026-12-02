// GET /api/context?destination=Tokyo&start=2027-04-05&end=2027-04-09
// City coordinates + weather + public holidays for a new trip. Free APIs, no key.
// Each part may be null/empty if a service is down; the app still works without it.

import type { NextRequest } from "next/server";
import { geocodeCity, getWeather } from "@/lib/apis/openmeteo";
import { getHolidays } from "@/lib/apis/nager";
import type { TripContext } from "@/lib/plan";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const destination = (p.get("destination") ?? "").slice(0, 120);
  const start = p.get("start") ?? "";
  const end = p.get("end") ?? "";
  if (!destination || !ISO.test(start) || !ISO.test(end)) {
    return Response.json({ error: "destination, start and end are required" }, { status: 400 });
  }

  const city = await geocodeCity(destination);
  if (!city) {
    const body: TripContext = { city: null, weather: null, holidays: [] };
    return Response.json(body);
  }

  const years = [Number(start.slice(0, 4)), Number(end.slice(0, 4))];
  const [weather, holidays] = await Promise.all([
    getWeather(city.lat, city.lon, start, end),
    getHolidays(city.countryCode, years),
  ]);
  const body: TripContext = {
    city: { name: city.name, country: city.country, countryCode: city.countryCode, lat: city.lat, lon: city.lon },
    weather,
    holidays: holidays.filter((h) => h.date >= start && h.date <= end),
  };
  return Response.json(body);
}
