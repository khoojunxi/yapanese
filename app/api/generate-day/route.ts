// POST /api/generate-day  (SPEC.md 4.1)
// The AI drafts one day; Nominatim then checks every place. The API key stays here on the server.

import { z } from "zod";
import { chatJSON, LLMError, LLM_ERROR_TEXT } from "@/lib/llm";
import { findPlace } from "@/lib/apis/googleplaces";
import { LANG_NAME } from "@/lib/plan";
import type { Activity, Day, Trip, TripPrefs } from "@/lib/types";
import { cascade } from "@/lib/planb";

const ActivityOut = z.object({
  title: z.string().min(1).max(140),
  kind: z.enum(["sight", "food", "shopping", "rest"]),
  placeName: z.string().min(1).max(140),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  start: z.string().regex(/^\d{2}:\d{2}$/, "use HH:MM"),
  durationMin: z.coerce.number().int().min(15).max(300),
  indoor: z.boolean(),
  priority: z.coerce.number().int().min(1).max(3),
  description: z.string().min(1).max(400),
  tips: z.string().max(300).nullish(),
});
const DayOut = z.object({ activities: z.array(ActivityOut).min(1).max(8) });

const RequestBody = z.object({
  prefs: z.object({
    destination: z.string().min(1).max(120),
    pace: z.enum(["relaxed", "normal", "packed"]),
    travellers: z.number().int().min(1).max(12),
    maxWalkKmPerDay: z.number(),
    maxActivitiesPerDay: z.number().int(),
    earliestStart: z.string(),
    latestEnd: z.string(),
    middayRest: z.boolean(),
    diet: z.array(z.string().max(60)).max(12),
    interests: z.array(z.string().max(60)).max(12),
    outputLang: z.enum(["en", "ms", "zh"]),
  }).passthrough(),
  dayIndex: z.number().int().min(0).max(30),
  totalDays: z.number().int().min(1).max(31),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  city: z.string().min(1).max(120),
  centre: z.object({ lat: z.number(), lon: z.number() }),
  avoid: z.array(z.string().max(140)).max(120).optional(),
  countryCode: z.string().max(2).optional(),
});

function systemPrompt(lang: string) {
  return `You are an expert travel planner for older, non-technical travellers.
Return ONLY valid JSON matching the schema. No markdown.
Rules:
- Respect: earliestStart, latestEnd, maxActivitiesPerDay, maxWalkKmPerDay, middayRest, diet.
- Never plan more stops than maxActivitiesPerDay (meals count as stops).
- Keep the whole day in one area: every stop within about 3 km of the others. No long trips to the edge of the city.
- Every stop must be a real, specific, named place that exists on a map. For meals, name a real restaurant, food hall or market (not "a ramen shop").
- Mark each activity indoor true/false honestly. Restaurants and food halls are indoor.
- Leave real travel time between stops (at least 15 minutes, more if they are far apart).
- priority 1 = the reason to visit this city; 3 = easy to skip.
- Give approximate lat/lon; they will be verified separately.
- Do not invent ticket prices, visa rules or exact opening hours.
- Write title/description/tips in ${lang}. Keep placeName as the place's common name for map search.
Schema: {"activities":[{"title":string,"kind":"sight"|"food"|"shopping"|"rest","placeName":string,"lat":number,"lon":number,"start":"HH:MM","durationMin":number,"indoor":boolean,"priority":1|2|3,"description":string (1-2 sentences),"tips":string|null}]}`;
}

function userPrompt(b: z.infer<typeof RequestBody>) {
  const { prefs } = b;
  return JSON.stringify({
    task: `Plan day ${b.dayIndex + 1} of ${b.totalDays} in ${b.city} on ${b.date}.`,
    variety:
      b.totalDays > 1
        ? `Each day covers a different part of the city. For day ${b.dayIndex + 1}, pick the area that fits best in a sensible order for a ${b.totalDays}-day visit, and avoid the city's other top areas that suit other days.`
        : undefined,
    prefs: {
      travellers: prefs.travellers,
      pace: prefs.pace,
      maxActivitiesPerDay: prefs.maxActivitiesPerDay,
      maxWalkKmPerDay: prefs.maxWalkKmPerDay,
      earliestStart: prefs.earliestStart,
      latestEnd: prefs.latestEnd,
      middayRest: prefs.middayRest ? "a free break between 12:00 and 15:00 (a meal stop is fine)" : false,
      diet: prefs.diet,
      interests: prefs.interests,
    },
    includeMeals: "Include lunch as a food stop that suits the diet.",
    alreadyPlannedOnOtherDays: b.avoid?.length
      ? `Do NOT use any of these places again (they are on other days): ${b.avoid.join("; ")}`
      : undefined,
  });
}

/** If the AI planned too many stops, drop the least important (latest first), keeping meals. */
function fitToLimit<T extends { priority: number; start: string; kind: string }>(list: T[], max: number): T[] {
  const kept = [...list];
  while (kept.length > Math.max(1, max)) {
    const victim = [...kept]
      .filter((a) => a.kind !== "food")
      .sort((x, y) => y.priority - x.priority || y.start.localeCompare(x.start))[0];
    if (!victim) break;
    kept.splice(kept.indexOf(victim), 1);
  }
  return kept;
}

export async function POST(request: Request) {
  const parsed = RequestBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const b = parsed.data;

  let out: z.infer<typeof DayOut>;
  try {
    out = await chatJSON(systemPrompt(LANG_NAME[b.prefs.outputLang]), userPrompt(b), DayOut, { temperature: 0.4 });
  } catch (e) {
    const err = e instanceof LLMError ? e : new LLMError("http", LLM_ERROR_TEXT.http);
    const status = err.code === "no_key" || err.code === "bad_key" ? 503 : err.code === "rate_limit" ? 429 : 502;
    return Response.json({ error: err.message, code: err.code }, { status });
  }

  const stamp = Date.now().toString(36);
  const activities: Activity[] = [];
  // Belt and braces: drop anything the AI repeated from another day.
  const used = new Set((b.avoid ?? []).map((n) => n.trim().toLowerCase()));
  const fresh = out.activities.filter((a) => !used.has(a.placeName.trim().toLowerCase()));
  for (const [i, a] of fitToLimit(fresh.length ? fresh : out.activities, b.prefs.maxActivitiesPerDay).entries()) {
    // Real data checks the facts: confirm the place with Google Places.
    const hit = await findPlace(a.placeName, b.city, b.centre, b.countryCode ?? "");
    activities.push({
      id: `d${b.dayIndex + 1}a${i + 1}-${stamp}`,
      title: a.title,
      kind: a.kind,
      place: hit
        ? {
            name: a.placeName,
            lat: hit.lat,
            lon: hit.lon,
            verified: true,
            ...(hit.localName ? { localName: hit.localName } : {}),
            ...(hit.localAddress ? { localAddress: hit.localAddress } : {}),
            ...(hit.openingHours ? { openingHours: hit.openingHours } : {}),
            ...(hit.placeId ? { placeId: hit.placeId } : {}),
          }
        : { name: a.placeName, lat: a.lat, lon: a.lon, verified: false },
      start: a.start,
      durationMin: a.durationMin,
      // A restaurant is indoors unless it's a market, street or stall.
      indoor: a.kind === "food" && !/market|street|stall|yatai|alley/i.test(`${a.title} ${a.placeName}`) ? true : a.indoor,
      priority: a.priority as 1 | 2 | 3,
      description: a.description,
      ...(a.tips ? { tips: a.tips } : {}),
    });
  }
  activities.sort((x, y) => x.start.localeCompare(y.start));

  const day: Day = { date: b.date, city: b.city, activities };
  // Make room to travel between stops (estimate + 10 min), pushing later stops back.
  const draft = { prefs: b.prefs as unknown as TripPrefs, days: [day] } as Trip;
  cascade(draft, 0);
  return Response.json({ day: draft.days[0] });
}
