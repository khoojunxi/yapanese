// Shared data model. Matches SPEC.md section 2.

export type Lang = "en" | "ms" | "zh";

export interface TripPrefs {
  destination: string; // free text, e.g. "Tokyo, Japan"
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  travellers: number;
  pace: "relaxed" | "normal" | "packed";
  maxWalkKmPerDay: number; // default 6 for relaxed
  maxActivitiesPerDay: number; // default 4 for relaxed
  earliestStart: string; // "09:00"
  latestEnd: string; // "21:00"
  middayRest: boolean; // wants a break 12:00–15:00
  diet: string[]; // e.g. ["no beef", "no pork", "vegetarian"]
  interests: string[]; // e.g. ["food", "markets", "temples"]
  budgetRM?: number; // optional, rough
  outputLang: Lang;
}

export interface Place {
  name: string; // display name in outputLang
  localName?: string; // name in the local language (from Google Places)
  address?: string;
  localAddress?: string; // address in local language, for the driver card
  lat: number;
  lon: number;
  verified: boolean; // true only if found by Google Places (demo places were checked by hand)
  openingHours?: string; // opening_hours text, e.g. "Tu-Su 09:30-17:00" (converted from Google)
  osmId?: string;
  placeId?: string; // Google Places id, when verified by Google
}

export type ActivityKind = "sight" | "food" | "shopping" | "transport" | "rest" | "hotel";

export interface Activity {
  id: string;
  title: string;
  kind: ActivityKind;
  place: Place;
  start: string; // "10:00" local time
  durationMin: number;
  indoor: boolean;
  priority: 1 | 2 | 3; // 1 = must do, 3 = nice to have (dropped first)
  description: string; // 1–2 sentences, outputLang
  tips?: string; // e.g. "Buy tickets online", outputLang
  planB?: Partial<Record<PlanBKind, Activity>>;
  replacedFrom?: string; // id of the activity this replaced (for diff display)
}

export type PlanBKind = "rain" | "closed" | "tired" | "late";

export interface Day {
  date: string; // YYYY-MM-DD
  city: string;
  hotel?: Place;
  activities: Activity[]; // sorted by start
}

export interface Trip {
  id: string;
  createdAt: string;
  prefs: TripPrefs;
  countryCode: string; // ISO 3166-1 alpha-2, from geocoding
  centre: { lat: number; lon: number };
  days: Day[];
  weather?: WeatherData;
  holidays?: Holiday[];
  isDemo?: boolean;
}

export interface HourWeather {
  time: string; // "2027-04-05T14:00" (local time at the destination)
  precipProb?: number;
  precipMm?: number;
  tempC: number;
}
export interface WeatherData {
  source: "forecast" | "last-year";
  hours: HourWeather[];
}
export interface Holiday {
  date: string;
  name: string;
  localName: string;
}

export type Severity = "red" | "orange" | "yellow";

export interface HealthIssue {
  id: string;
  rule: RuleId;
  severity: Severity;
  dayIndex: number;
  activityId?: string;
  message: string; // human-readable, outputLang
  reason?: string; // short form for the "What changed" list, e.g. "75% rain at 2:00 pm"
  fix?: FixAction; // what "Fix" will do; undefined = advice only
}

export type RuleId =
  | "CLOSED"
  | "RAIN_OUTDOOR"
  | "TIGHT_TRANSFER"
  | "HOLIDAY"
  | "OVERLOADED_DAY"
  | "NO_REST"
  | "LATE_RETURN"
  | "EARLY_START"
  | "HEAT";

export type FixAction =
  | { type: "useAlt"; activityId: string; kind: PlanBKind }
  | { type: "shift"; activityId: string; newStart: string }
  | { type: "drop"; activityId: string }
  | { type: "insertRest"; dayIndex: number; at: string };

export interface HealthReport {
  score: number;
  issues: HealthIssue[];
  checkedAt: string;
}
