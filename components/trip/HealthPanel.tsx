"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { Activity, HealthIssue, HealthReport, Severity, Trip } from "@/lib/types";
import { canFix, type Change } from "@/lib/fix";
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
  onFix: (issue: HealthIssue) => void;
  onFixAll: () => void;
  changes: Change[];
  canUndo: boolean;
  onUndo: () => void;
  onShowDay: (dayIndex: number) => void;
  locked?: boolean; // a simulation is on screen: no fixing until it's kept or cancelled
}

export default function HealthPanel({
  trip,
  report,
  onShow,
  onFix,
  onFixAll,
  changes,
  canUndo,
  onUndo,
  onShowDay,
  locked = false,
}: HealthPanelProps) {
  const { score, issues } = report;
  const reds = issues.filter((i) => i.severity === "red").length;
  const fixable = locked ? 0 : issues.filter((i) => canFix(trip, i)).length;

  return (
    <section aria-labelledby="health-title" className="mt-6 rounded-3xl border border-teal-900/10 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
        <HealthRing score={score} />
        <div className="flex-1">
          <h2 id="health-title" className="text-3xl font-bold text-teal-950">
            Trip Health Check
          </h2>
          <p className="mt-1 text-xl font-semibold text-teal-900">{BAND_WORDS[scoreBand(score)]}</p>
          <p className="mt-1 text-lg text-teal-900/75">
            {issues.length === 0
              ? "We checked weather, opening hours, holidays and travel times. No problems found. 🎉"
              : `We checked weather, opening hours, holidays and travel times and found ${issues.length} ${
                  issues.length === 1 ? "thing" : "things"
                } to look at${reds ? `, ${reds} of them important` : ""}.`}
          </p>
        </div>
        {fixable > 0 && (
          <button
            type="button"
            onClick={onFixAll}
            className="h-16 w-full shrink-0 rounded-2xl bg-teal-700 px-7 text-xl font-semibold text-white shadow-lg shadow-teal-900/20 transition hover:bg-teal-800 focus:outline-none focus:ring-4 focus:ring-teal-600/30 sm:w-auto"
          >
            ✨ Fix all
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {changes.length > 0 && (
          <motion.div
            key={changes.map((c) => c.text).join("|")}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-6 rounded-2xl border border-green-200 bg-green-50 p-5"
            role="status"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-2xl font-bold text-green-900">✅ What changed</h3>
              {canUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="inline-flex h-12 items-center rounded-2xl border-2 border-green-700 bg-white px-5 text-lg font-semibold text-green-800 hover:bg-green-100"
                >
                  ↩ Undo
                </button>
              )}
            </div>
            <ul className="mt-3 space-y-2">
              {changes.map((c, idx) => (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => onShowDay(c.dayIndex)}
                    className="w-full rounded-xl px-2 py-1 text-left text-lg text-green-950 hover:bg-green-100"
                  >
                    {c.text}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      {issues.length > 0 && (
        <ul className="mt-6 space-y-3">
          {issues.map((i) => {
            const s = SEVERITY_STYLE[i.severity];
            const fix = describeFix(trip, i);
            const fixNow = !locked && canFix(trip, i);
            return (
              <li key={i.id} className={`rounded-2xl border-l-8 ${s.border} bg-stone-50 px-4 py-4`}>
                <span className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-base font-semibold ${s.chip}`}>
                    <span className={`h-2.5 w-2.5 rounded-full ${s.dot}`} aria-hidden="true" />
                    {s.label}
                  </span>
                  <span className="text-base font-semibold text-teal-900/70">Day {i.dayIndex + 1}</span>
                </span>
                <p className="mt-2 text-lg font-medium text-teal-950">{i.message}</p>
                {fix && <p className="mt-1 text-base text-teal-900/75">{fixNow ? "Fix: " : "Suggested fix: "}{fix}</p>}
                <div className="mt-3 flex flex-wrap gap-3">
                  {fixNow && (
                    <button
                      type="button"
                      onClick={() => onFix(i)}
                      className="inline-flex h-12 items-center rounded-2xl bg-teal-700 px-5 text-lg font-semibold text-white hover:bg-teal-800"
                    >
                      Fix
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onShow(i)}
                    className="inline-flex h-12 items-center rounded-2xl border-2 border-teal-700 bg-white px-5 text-lg font-semibold text-teal-800 hover:bg-teal-50"
                  >
                    Show me →
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
