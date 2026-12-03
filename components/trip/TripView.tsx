"use client";

import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { HealthIssue, Severity, Trip } from "@/lib/types";
import { dateRange, daySummary, shortDate, weatherAt } from "@/lib/format";
import { applyFix, chooseBackup, fixAll, type Change, type FixResult } from "@/lib/fix";
import { checkTrip } from "@/lib/health";
import { findActivity } from "@/lib/planb";
import { travelLeg } from "@/lib/travel";
import type { SimResult } from "@/lib/chaos";
import ActivityCard from "./ActivityCard";
import ChaosPanel from "./ChaosPanel";
import HealthPanel, { SEVERITY_STYLE } from "./HealthPanel";

const SEVERITY_RANK: Record<Severity, number> = { red: 0, orange: 1, yellow: 2 };
const HISTORY_LIMIT = 10;
const FLASH_MS = 2600;

function MapLoading() {
  return (
    <div className="flex h-full w-full items-center justify-center rounded-3xl bg-teal-50 text-lg text-teal-800">
      Loading map…
    </div>
  );
}

const TripMap = dynamic(() => import("./TripMap"), { ssr: false, loading: MapLoading });

const PACE_LABEL = { relaxed: "Relaxed pace", normal: "Normal pace", packed: "Packed pace" };

export default function TripView({ trip: original, onSave }: { trip: Trip; onSave?: (trip: Trip) => void }) {
  const [saved, setSaved] = useState(original);
  const [preview, setPreview] = useState<SimResult | null>(null);
  // While a simulation is shown, the page displays the simulated trip.
  const trip = preview?.trip ?? saved;
  const [history, setHistory] = useState<Trip[]>([]);
  const [changes, setChanges] = useState<Change[]>([]);
  const [flashIds, setFlashIds] = useState<string[]>([]);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [dayIndex, setDayIndex] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);

  function flash(ids: string[]) {
    setFlashIds(ids);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashIds([]), FLASH_MS);
  }

  function commit(result: FixResult | null) {
    if (!result || !result.changes.length) return;
    setHistory((h) => [...h, saved].slice(-HISTORY_LIMIT));
    setSaved(result.trip);
    onSave?.(result.trip); // real trips: keep the change on this device
    setChanges(result.changes);
    flash(result.changes.flatMap((c) => c.activityIds));
  }

  function runSimulation(result: SimResult) {
    setPreview(result);
    setChanges([]);
    const first = result.changes[0];
    if (first) setDayIndex(first.dayIndex);
    setActiveId(null);
    flash(result.changes.flatMap((c) => c.activityIds));
    requestAnimationFrame(() =>
      document.getElementById("day-plan")?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  }

  function keepSimulation() {
    if (!preview) return;
    commit({ trip: preview.trip, changes: preview.changes });
    setPreview(null);
  }

  function undo() {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setSaved(prev);
    onSave?.(prev);
    setChanges([]);
    setFlashIds([]);
  }

  function titleOf(id?: string) {
    return id ? findActivity(original, id)?.activity.title : undefined;
  }

  const day = trip.days[dayIndex];
  const summary = daySummary(trip, day.date);
  const { prefs } = trip;
  // checkedAt is fixed so the server and browser render the same report.
  const report = useMemo(() => checkTrip(trip, trip.createdAt), [trip]);
  const locked = preview !== null; // no edits while looking at a simulation

  function worstOnDay(i: number): Severity | null {
    const found = report.issues.filter((x) => x.dayIndex === i);
    if (!found.length) return null;
    return found.reduce((w, x) => (SEVERITY_RANK[x.severity] < SEVERITY_RANK[w] ? x.severity : w), found[0].severity);
  }

  function selectFromMap(id: string) {
    setActiveId(id);
    document.getElementById(`act-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function showIssue(issue: HealthIssue) {
    setDayIndex(issue.dayIndex);
    setActiveId(issue.activityId ?? null);
    // Wait one frame so the chosen day's cards are on the page.
    requestAnimationFrame(() => {
      const target = issue.activityId
        ? document.getElementById(`act-${issue.activityId}`)
        : document.getElementById("day-plan");
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const map = (
    <TripMap activities={day.activities} activeId={activeId} onSelect={selectFromMap} />
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-40 sm:px-6">
      {/* Top bar */}
      <nav className="flex items-center justify-between py-4">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center pr-3 text-lg font-medium text-teal-800 hover:text-teal-950"
        >
          ← Home
        </Link>
        {trip.isDemo && (
          <span className="rounded-full bg-amber-100 px-3 py-1 text-base font-semibold text-amber-900">
            Demo trip
          </span>
        )}
      </nav>

      {/* Trip header */}
      <header className="rounded-3xl bg-teal-800 p-6 text-white sm:p-8">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{prefs.destination}</h1>
        <p className="mt-2 text-xl text-teal-50">
          {dateRange(prefs.startDate, prefs.endDate)} · {trip.days.length} {trip.days.length === 1 ? "day" : "days"}
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-base">
          <span className="rounded-full bg-white/15 px-3 py-1">
            👥 {prefs.travellers} {prefs.travellers === 1 ? "traveller" : "travellers"}
          </span>
          <span className="rounded-full bg-white/15 px-3 py-1">🐢 {PACE_LABEL[prefs.pace]}</span>
          {prefs.diet.length > 0 && (
            <span className="rounded-full bg-white/15 px-3 py-1">🍽️ {prefs.diet.join(", ")}</span>
          )}
          {trip.weather && (
            <span className="rounded-full bg-white/15 px-3 py-1">
              {trip.isDemo
                ? "🌤️ Sample weather for the demo"
                : trip.weather.source === "forecast"
                  ? "🌤️ Weather forecast"
                  : "🌤️ Based on last year's weather"}
            </span>
          )}
        </div>
        <Link
          href={`/trip/${trip.id}/today`}
          className="mt-5 inline-flex h-14 items-center gap-2 rounded-2xl bg-white px-6 text-xl font-semibold text-teal-800 shadow hover:bg-teal-50"
        >
          📱 Today mode
        </Link>
      </header>

      <HealthPanel
        trip={trip}
        report={report}
        onShow={showIssue}
        locked={locked}
        onFix={(issue) => commit(applyFix(trip, issue))}
        onFixAll={() => commit(fixAll(trip))}
        changes={changes}
        canUndo={history.length > 0}
        onUndo={undo}
        onShowDay={(i) => {
          setDayIndex(i);
          setActiveId(null);
          requestAnimationFrame(() =>
            document.getElementById("day-plan")?.scrollIntoView({ behavior: "smooth", block: "start" })
          );
        }}
      />

      {/* Day tabs */}
      <div className="sticky top-0 z-[500] -mx-4 mt-6 bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Trip days">
          {trip.days.map((d, i) => {
            const worst = worstOnDay(i);
            return (
            <button
              key={d.date}
              role="tab"
              aria-selected={i === dayIndex}
              onClick={() => {
                setDayIndex(i);
                setActiveId(null);
              }}
              className={`min-h-14 shrink-0 rounded-2xl border-2 px-4 text-left transition ${
                i === dayIndex
                  ? "border-teal-700 bg-teal-700 text-white"
                  : "border-teal-200 bg-white text-teal-900 hover:border-teal-500"
              }`}
            >
              <span className="flex items-center gap-1.5 text-lg font-bold leading-tight">
                Day {i + 1}
                {worst && (
                  <span
                    className={`h-2.5 w-2.5 rounded-full ring-2 ring-white ${SEVERITY_STYLE[worst].dot}`}
                    title={`${SEVERITY_STYLE[worst].label} on this day`}
                  />
                )}
              </span>
              <span className={`block text-sm ${i === dayIndex ? "text-teal-50" : "text-teal-900/70"}`}>
                {shortDate(d.date)}
              </span>
            </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[3fr_2fr]">
        {/* Timeline */}
        <section id="day-plan" className="scroll-mt-24" aria-label={`Day ${dayIndex + 1} plan`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-3xl font-bold text-teal-950">
                Day {dayIndex + 1}: {shortDate(day.date)}
              </h2>
              <p className="mt-1 text-lg text-teal-900/75">
                {day.city} · {day.activities.length} stops
                {summary &&
                  ` · ${summary.icon} up to ${summary.maxTemp}°C` +
                    (summary.rain >= 40 ? ` · rain likely around ${summary.rainAt}` : "")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="inline-flex h-12 items-center rounded-2xl border-2 border-teal-700 bg-white px-5 text-lg font-semibold text-teal-800 lg:hidden"
              aria-expanded={showMap}
            >
              {showMap ? "Hide map" : "🗺️ Show map"}
            </button>
          </div>

          {showMap && (
            <div className="mt-4 h-80 overflow-hidden rounded-3xl border border-teal-900/10 lg:hidden">{map}</div>
          )}

          <ol className="mt-5">
            <AnimatePresence initial={false} mode="popLayout">
            {day.activities.map((a, i) => {
              const next = day.activities[i + 1];
              const leg = next ? travelLeg(a.place, next.place, prefs.pace) : null;
              return (
                <motion.li
                  key={a.id}
                  layout
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                >
                  <ActivityCard
                    activity={a}
                    number={i + 1}
                    weather={weatherAt(trip, day.date, a.start)}
                    issues={report.issues.filter((x) => x.activityId === a.id)}
                    active={a.id === activeId}
                    flash={flashIds.includes(a.id)}
                    replacedTitle={titleOf(a.replacedFrom)}
                    pace={prefs.pace}
                    city={day.city}
                    onHover={setActiveId}
                    canChange={!locked}
                    onUseBackup={(kind) => commit(chooseBackup(trip, a.id, kind))}
                  />
                  {leg && (
                    <p className="my-2 ml-9 border-l-4 border-dotted border-teal-300 py-3 pl-6 text-lg text-teal-900/75">
                      {leg.mode === "walk"
                        ? `🚶 About ${leg.minutes} min walk`
                        : `🚆 About ${leg.minutes} min by train or taxi`}
                      <span className="text-base text-teal-900/50"> (estimate)</span>
                    </p>
                  )}
                </motion.li>
              );
            })}
            </AnimatePresence>
          </ol>
          {day.activities.some((a) => a.place.placeId) && (
            <p className="mt-4 text-sm text-teal-900/60">Place details from Google Maps</p>
          )}
        </section>

        {/* Map (desktop) */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 h-[calc(100vh-7rem)] overflow-hidden rounded-3xl border border-teal-900/10 shadow-sm">
            {map}
          </div>
        </aside>
      </div>

      {trip.isDemo && (
        <section className="mt-12 flex flex-col items-start gap-4 rounded-3xl border border-teal-900/10 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-2xl font-semibold text-teal-950">Like what you see?</p>
            <p className="mt-1 text-lg text-teal-900/75">Plan your own trip in a few easy steps.</p>
          </div>
          <Link
            href="/plan"
            className="inline-flex h-14 items-center rounded-2xl bg-teal-700 px-7 text-xl font-semibold text-white hover:bg-teal-800"
          >
            Plan a trip →
          </Link>
        </section>
      )}

      <ChaosPanel trip={trip} dayIndex={dayIndex} onRun={runSimulation} hidden={locked} />

      {preview && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-0 z-[950] border-t-4 border-amber-400 bg-amber-50 px-4 pb-5 pt-4 shadow-[0_-8px_30px_rgba(0,0,0,0.15)] sm:px-6"
        >
          <div className="mx-auto max-w-3xl">
            <p className="text-base font-bold uppercase tracking-wide text-amber-800">🧪 Simulation</p>
            <p className="text-2xl font-bold text-amber-950">{preview.label}</p>
            <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-lg text-amber-950">
              {preview.changes.map((c, i) => (
                <li key={i}>• {c.text}</li>
              ))}
            </ul>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={keepSimulation}
                className="inline-flex h-14 items-center justify-center rounded-2xl bg-teal-700 px-6 text-xl font-semibold text-white hover:bg-teal-800"
              >
                ✅ Keep these changes
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setFlashIds([]);
                }}
                className="inline-flex h-14 items-center justify-center rounded-2xl border-2 border-amber-700 bg-white px-6 text-xl font-semibold text-amber-900 hover:bg-amber-100"
              >
                ✕ Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
