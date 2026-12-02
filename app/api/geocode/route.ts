// GET /api/geocode?q=Senso-ji&city=Tokyo&lat=35.68&lon=139.76
// Nominatim proxy (server side, 1 request per second, cached). Returns { place } or { place: null }.

import type { NextRequest } from "next/server";
import { geocodePlace } from "@/lib/apis/nominatim";

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const q = (p.get("q") ?? "").slice(0, 160);
  const city = (p.get("city") ?? "").slice(0, 120);
  const lat = Number(p.get("lat"));
  const lon = Number(p.get("lon"));
  if (!q || !city || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return Response.json({ error: "q, city, lat and lon are required" }, { status: 400 });
  }
  const place = await geocodePlace(q, city, { lat, lon });
  return Response.json({ place });
}
