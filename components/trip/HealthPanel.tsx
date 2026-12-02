import type { Activity, HealthIssue, HealthReport, Severity, Trip } from "@/lib/types";
import { scoreBand } from "@/lib/health";
import { clock } from "@/lib/format";
import HealthRing, { BAND_WORDS } from "./HealthRing";

export const SEVERITY_STYLE: Record<Severity, { label: string; dot: string; chip: string; border: string }> = {
  red: { label: "Must fix", dot: "bg-[#DC2626]", chip: "bg-red-50 text-red-700", border: "border-red-300" },
  orange: { label: "Should fix", dot: "bg-[#EA580C]", chip: "bg-orange-50 text-orange-800", border: "border-orange-300" },
  yellow: { label: "Good to fix", dot: "bg-[#CA8A04]", chip: "bg-yellow-50 text-yellow-800", border: "border-yellow-300" },
};

function findActivity(trip: Trip, id: string): Activity | undefined {
  for (const d of trip.days) {
    const a = d.activities.find((x) => x.id === id);
    if (a) return a;
  }
}

/** Plain-English description of what the fix would do. */
export function describeFix(trip: Trip, issue: HealthIssue): string | null {
  const f = issue.fix;
  if (!f) return null;
  if (f.type === "insertRest") return `Add a rest break at ${clock(f.at)}.`;
  const a = findActivity(trip, f.activityId);
  if (!a) return null;
  switch (f.type) {
    case "useAlt": {
      const alt = a.planB?.[f.kind];
      return alt ? `Swap in the backup: ${alt.title}.` : `Find a backup for ${a.title}.`;
    }
    case "shift":
      return `Move ${a.title} to ${clock(f.newStart)}.`;
    case "drop":
      return `Skip ${a.title}${a.priority === 3 ? " (it's optional)" : ""}.`;
  }
}

export interface HealthPanelProps {
  trip: Trip;
  report: HealthReport;
  onShow: (issue: HealthIssue) => void;
}

export default function HealthPanel({ trip, report, onShow }: HealthPanelProps) {
  const { score, issues } = report;
  const reds = issues.filter((i) => i.severity === "red").length;

  return (
    <section aria-labelledby="health-title" className="mt-6 rounded-3xl border border-teal-900/10 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
        <HealthRing score={score} />
        <div>
          <h2 id="health-title" className="text-3xl font-bold text-teal-950">
            Trip Health Check
          </h2>
          <p className="mt-1 text-xl font-semibold text-teal-900">{BAND_WORDS[scoreBand(score)]}</p>
          <p className="mt-1 text-lg text-teal-900/75">
            {issues.length === 0
              ? "We checked weather, opening hours, holidays and travel times. No problems found."
              : `We checked weather, opening hours, holidays and travel times and found ${issues.length} ${
                  issues.length === 1 ? "thing" : "things"
                } to look at${reds ? `, ${reds} of them important` : ""}.`}
          </p>
        </div>
      </div>

      {issues.length > 0 && (
        <ul className="mt-6 space-y-3">
          {issues.map((i) => {
            const s = SEVERITY_STYLE[i.severity];
            const fix = describeFix(trip, i);
            return (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => onShow(i)}
                  className={`w-full rounded-2xl border-l-8 ${s.border} bg-stone-50 px-4 py-4 text-left transition hover:bg-stone-100 focus:outline-none focus:ring-4 focus:ring-teal-600/20`}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-base font-semibold ${s.chip}`}>
                      <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} aria-hidden="true" />
                      {s.label}
                    </span>
                    <span className="text-base font-semibold text-teal-900/70">Day {i.dayIndex + 1}</span>
                  </span>
                  <span className="mt-2 block text-lg font-medium text-teal-950">{i.message}</span>
                  {fix && <span className="mt-1 block text-base text-teal-900/75">Suggested fix: {fix}</span>}
                  <span className="mt-1 block text-base font-semibold text-teal-700">Show me →</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
