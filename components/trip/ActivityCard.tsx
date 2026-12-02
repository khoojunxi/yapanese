import type { Activity, HealthIssue, HourWeather, PlanBKind, RuleId } from "@/lib/types";
import { duration, rainChance, timeRange, weatherIcon } from "@/lib/format";
import { mapsLink } from "@/lib/travel";

const BACKUP_LABEL: Record<PlanBKind, string> = {
  rain: "🌧️ Rain",
  closed: "🚫 Closed",
  tired: "😮‍💨 Tired",
  late: "⏰ Late",
};

const ISSUE_LABEL: Partial<Record<RuleId, string>> = {
  CLOSED: "🚫 Closed then",
  RAIN_OUTDOOR: "🌧️ Rain likely",
  TIGHT_TRANSFER: "⏱️ Not enough time to get here",
  LATE_RETURN: "🌙 Ends late",
  EARLY_START: "⏰ Starts early",
  HEAT: "🥵 Very hot",
};

function Chip({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "teal" | "amber" | "red" }) {
  const tones = {
    plain: "bg-stone-100 text-stone-700",
    teal: "bg-teal-100 text-teal-800",
    amber: "bg-amber-100 text-amber-900",
    red: "bg-red-50 text-red-700",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-base font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export interface ActivityCardProps {
  activity: Activity;
  number: number;
  weather?: HourWeather;
  issues?: HealthIssue[];
  active: boolean;
  flash?: boolean; // just changed by a fix: glow amber for a moment
  replacedTitle?: string; // the original stop this Plan B replaced
  onHover: (id: string | null) => void;
}

export default function ActivityCard({
  activity: a,
  number,
  weather,
  issues = [],
  active,
  flash = false,
  replacedTitle,
  onHover,
}: ActivityCardProps) {
  const rain = rainChance(weather);
  const backups = (Object.keys(a.planB ?? {}) as PlanBKind[]).filter((k) => a.planB?.[k]);
  const hasRed = issues.some((i) => i.severity === "red");
  const idleBorder = hasRed ? "border-red-300" : issues.length ? "border-orange-300" : "border-teal-900/10";

  return (
    <article
      id={`act-${a.id}`}
      onMouseEnter={() => onHover(a.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(a.id)}
      className={`scroll-mt-24 rounded-3xl border p-5 shadow-sm transition-colors duration-700 sm:p-6 ${
        flash ? "bg-amber-50" : "bg-white"
      } ${active || flash ? "border-amber-400 ring-4 ring-amber-200/60" : idleBorder}`}
    >
      <div className="flex items-start gap-4">
        <span
          className={`mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-bold text-white transition ${
            active ? "bg-amber-500" : "bg-teal-700"
          }`}
          aria-hidden="true"
        >
          {number}
        </span>
        <div className="min-w-0 flex-1">
          {(flash || replacedTitle) && (
            <p className="mb-1 flex flex-wrap gap-2">
              {flash && <Chip tone="amber">✨ Just changed</Chip>}
              {replacedTitle && <Chip tone="teal">🔁 Plan B · instead of {replacedTitle}</Chip>}
            </p>
          )}
          <p className="text-lg font-semibold text-teal-800">
            {timeRange(a.start, a.durationMin)}
            <span className="font-normal text-teal-900/60"> · {duration(a.durationMin)}</span>
          </p>
          <h3 className="mt-1 text-2xl font-bold leading-snug text-teal-950">{a.title}</h3>
          {a.place.localName && a.place.localName !== a.place.name && (
            <p className="mt-0.5 text-base text-teal-900/60">
              {a.place.name} · <span lang="ja">{a.place.localName}</span>
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {issues.map((i) =>
              ISSUE_LABEL[i.rule] ? (
                <Chip key={i.id} tone={i.severity === "red" ? "red" : "amber"}>
                  {ISSUE_LABEL[i.rule]}
                </Chip>
              ) : null
            )}
            <Chip>{a.indoor ? "🏠 Indoor" : "🌳 Outdoor"}</Chip>
            {weather && (
              <Chip tone={rain !== undefined && rain >= 60 && !a.indoor ? "red" : "plain"}>
                {weatherIcon(weather)} {Math.round(weather.tempC)}°C
                {rain !== undefined && rain >= 20 && ` · ${rain}% rain`}
              </Chip>
            )}
            {a.priority === 1 && <Chip tone="teal">★ Must see</Chip>}
            {a.priority === 3 && <Chip>Optional</Chip>}
            {!a.place.verified && <Chip tone="amber">⚠️ Location not verified, please check</Chip>}
          </div>

          <p className="mt-3 text-lg leading-relaxed text-teal-950/80">{a.description}</p>
          {a.tips && (
            <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-lg text-amber-950">💡 {a.tips}</p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              href={mapsLink(a.place)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center gap-2 rounded-2xl bg-teal-700 px-5 text-lg font-semibold text-white hover:bg-teal-800"
            >
              Directions ↗
            </a>
            {backups.length > 0 && (
              <p className="text-base text-teal-900/70">
                Backup ready: {backups.map((k) => BACKUP_LABEL[k]).join(" · ")}
              </p>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
