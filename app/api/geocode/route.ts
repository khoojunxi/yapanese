// GET /api/geocode?q=Senso-ji&city=Tokyo&lat=35.68&lon=139.76&cc=JP
// Google Places lookup on the server (the key never reaches the browser).
// Returns { place } or { place: null } when it isn't found or there's no key.

import type { NextRequest } from "next/server";
import { findPlace, lastGoogleStatus } from "@/lib/apis/googleplaces";

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const q = (p.get("q") ?? "").slice(0, 160);
  const city = (p.get("city") ?? "").slice(0, 120);
  const cc = (p.get("cc") ?? "").slice(0, 2);
  const lat = Number(p.get("lat"));
  const lon = Number(p.get("lon"));
  if (!q || !city || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return Response.json({ error: "q, city, lat and lon are required" }, { status: 400 });
  }
  const place = await findPlace(q, city, { lat, lon }, cc);
  // "status" says why a lookup failed (no key, API not enabled, billing...). It never contains the key.
  return Response.json({ place, status: lastGoogleStatus });
}
