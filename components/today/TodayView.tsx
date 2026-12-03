"use client";

import Link from "next/link";
import { use, useState } from "react";
import { browser } from "react-dom";
import type { Place, Trip } from "@/lib/types";
import { simulateClosed, simulateRunningLate, simulateTired } from "@/lib/chaos";
import { chooseBackup, type FixResult } from "@/lib/fix";
import { clock, duration, shortDate, weatherAt, weatherIcon } from "@/lib/format";
import { mapsLink, travelLeg } from "@/lib/travel";
import { nextStop, pickDayIndex } from "@/lib/today";
import DriverCard from "./DriverCard";
import EmergencyCard from "./EmergencyCard";

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const doneKey = (tripId: string) => `yapanese:done:${tripId}`;

function loadDone(tripId: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(doneKey(tripId)) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function saveDone(tripId: string, ids: string[]) {
  try {
    localStorage.setItem(doneKey(tripId), JSON.stringify(ids));
  } catch {
    /* private mode: progress just isn't remembered */
  }
}

interface Notice {
  title: string;
  lines: string[];
  undo?: Trip; // the trip before the change
}

const bigBtn = "flex h-16 w-full items-center justify-center gap-2 rounded-2xl text-xl font-semibold transition focus:outline-none focus:ring-4";

export default function TodayView({ trip: initial, onSave }: { trip: Trip; onSave?: (trip: Trip) => void }) {
  // Uses today's date and saved progress from this device, so render only in the browser.
  use(browser("Today mode reads the date and saved progress on this device."));
  const [trip, setTrip] = useState(initial);
  const [dayIndex, setDayIndex] = useState(() => pickDayIndex(initial, todayISO()));
  const [done, setDone] = useState<string[]>(() => loadDone(initial.id));
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sheet, setSheet] = useState<null | "menu" | "late">(null);
  const [driverFor, setDriverFor] = useState<Place | null>(null);
  const [lost, setLost] = useState(false);

  const day = trip.days[dayIndex];
  const { next, previous, after, index, total } = nextStop(day, done);
  const isToday = day.date === todayISO();

  function markDone(ids: string[]) {
    setDone(ids);
    saveDone(trip.id, ids);
  }

  function apply(result: FixResult | null, title: string, nothing: string) {
    setSheet(null);
    if (!result || !result.changes.length) {
      setNotice({ title, lines: [nothing] });
      return;
    }
    setNotice({ title, lines: result.changes.map((c) => c.text.replace(/^Day \d+: /, "")), undo: trip });
    setTrip(result.trip);
    onSave?.(result.trip);
  }

  function undoChange() {
    if (!notice?.undo) return;
    setTrip(notice.undo);
    onSave?.(notice.undo);
    setNotice(null);
  }

  const leg = next && previous ? travelLeg(previous.place, next.place, trip.prefs.pace) : null;
  const weather = next ? weatherAt(trip, day.date, next.start) : undefined;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-xl flex-col px-4 pb-10 pt-4">
      <nav className="flex items-center justify-between">
        <Link href={`/trip/${trip.id}`} className="inline-flex min-h-11 items-center pr-3 text-lg font-medium text-teal-800">
          ← Full plan
        </Link>
        <label className="flex items-center gap-2 text-lg text-teal-900">
          <span className="sr-only">Day</span>
          <select
            value={dayIndex}
            onChange={(e) => {
              setDayIndex(Number(e.target.value));
              setNotice(null);
            }}
            className="h-12 rounded-2xl border-2 border-teal-200 bg-white px-3 text-lg font-semibold text-teal-900"
          >
            {trip.days.map((d, i) => (
              <option key={d.date} value={i}>
                Day {i + 1} · {shortDate(d.date)}
                {d.date === todayISO() ? " (today)" : ""}
              </option>
            ))}
          </select>
        </label>
      </nav>

      <p className="mt-3 text-lg text-teal-900/70">
        {isToday ? "Today" : `Day ${dayIndex + 1}`} in {day.city}
        {next ? ` · stop ${index + 1} of ${total}` : ""}
      </p>

      {notice && (
        <div role="status" className="mt-4 rounded-3xl border border-green-200 bg-green-50 p-5">
          <p className="text-2xl font-bold text-green-900">{notice.title}</p>
          <ul className="mt-2 space-y-1 text-lg text-green-950">
            {notice.lines.map((l, i) => (
              <li key={i}>• {l}</li>
            ))}
          </ul>
          <div className="mt-3 flex gap-3">
            <button type="button" onClick={() => setNotice(null)} className="h-12 rounded-2xl bg-green-700 px-5 text-lg font-semibold text-white">
              OK
            </button>
            {notice.undo && (
              <button type="button" onClick={undoChange} className="h-12 rounded-2xl border-2 border-green-700 bg-white px-5 text-lg font-semibold text-green-800">
                ↩ Undo
              </button>
            )}
          </div>
        </div>
      )}

      {next ? (
        <>
          <section aria-label="Next stop" className="mt-4 rounded-3xl bg-teal-800 p-6 text-white shadow-lg">
            <p className="text-lg font-semibold uppercase tracking-wide text-teal-100">Next</p>
            <p className="mt-1 text-5xl font-bold">{clock(next.start)}</p>
            <h1 className="mt-3 text-4xl font-bold leading-tight">{next.title}</h1>
            {next.place.localName && next.place.localName !== next.place.name && (
              <p className="mt-1 text-xl text-teal-100">{next.place.localName}</p>
            )}
            <p className="mt-4 text-xl text-teal-50">
              {leg
                ? leg.mode === "walk"
                  ? `🚶 About ${leg.minutes} min walk from ${previous!.place.name}.`
                  : `🚆 About ${leg.minutes} min by train or taxi from ${previous!.place.name}.`
                : "📍 Your first stop of the day."}
            </p>
            <p className="mt-2 text-lg text-teal-100">
              {next.indoor ? "🏠 Indoors" : "🌳 Outdoors"} · stay about {duration(next.durationMin)}
              {weather ? ` · ${weatherIcon(weather)} ${Math.round(weather.tempC)}°C` : ""}
            </p>
            {next.tips && <p className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-lg">💡 {next.tips}</p>}
            {!next.place.verified && (
              <p className="mt-4 rounded-2xl bg-amber-100 px-4 py-3 text-lg text-amber-950">⚠️ Location not verified. Please check.</p>
            )}
          </section>

          <div className="mt-5 grid gap-3">
            <a
              href={mapsLink(next.place, day.city)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${bigBtn} bg-teal-700 text-white hover:bg-teal-800 focus:ring-teal-600/30`}
            >
              🧭 Navigate
            </a>
            <button
              type="button"
              onClick={() => setDriverFor(next.place)}
              className={`${bigBtn} border-2 border-teal-700 bg-white text-teal-800 hover:bg-teal-50 focus:ring-teal-600/20`}
            >
              🚕 Show driver
            </button>
            <button
              type="button"
              onClick={() => {
                markDone([...done, next.id]);
                setNotice(null);
              }}
              className={`${bigBtn} bg-green-600 text-white hover:bg-green-700 focus:ring-green-600/30`}
            >
              ✅ Done → next
            </button>
          </div>

          <p className="mt-4 text-lg text-teal-900/75">
            {after ? `After this: ${after.title}, ${clock(after.start)}.` : "This is the last stop today."}
          </p>
        </>
      ) : (
        <section className="mt-6 rounded-3xl bg-green-50 p-6 text-center">
          <p className="text-5xl">🎉</p>
          <h1 className="mt-2 text-4xl font-bold text-green-900">That&apos;s everything for {isToday ? "today" : `Day ${dayIndex + 1}`}!</h1>
          <p className="mt-2 text-xl text-green-900/80">Time to rest. Well done.</p>
          {dayIndex < trip.days.length - 1 && (
            <button
              type="button"
              onClick={() => setDayIndex(dayIndex + 1)}
              className={`${bigBtn} mt-5 bg-teal-700 text-white`}
            >
              See Day {dayIndex + 2} →
            </button>
          )}
        </section>
      )}

      {previous && done.includes(previous.id) && (
        <button
          type="button"
          onClick={() => markDone(done.filter((id) => id !== previous.id))}
          className="mt-3 inline-flex h-12 items-center self-start text-lg font-semibold text-teal-800"
        >
          ↩ Oops, go back to {previous.title}
        </button>
      )}

      <button
        type="button"
        onClick={() => setSheet("menu")}
        className={`${bigBtn} mt-8 h-20 bg-amber-400 text-2xl font-bold text-amber-950 hover:bg-amber-300 focus:ring-amber-300`}
      >
        😟 Something went wrong
      </button>

      {sheet && (
        <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/40" onClick={() => setSheet(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="What went wrong?"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-6"
          >
            {sheet === "menu" ? (
              <>
                <h2 className="text-3xl font-bold text-teal-950">What went wrong?</h2>
                <div className="mt-4 grid gap-3">
                  {next && (
                    <>
                      <SheetOption
                        icon="🌧️"
                        title="It's raining"
                        onClick={() =>
                          next.indoor
                            ? apply(null, "No change needed", `${next.title} is indoors. Take an umbrella for the walk.`)
                            : apply(
                                chooseBackup(trip, next.id, "rain"),
                                "Switched to an indoor plan",
                                `There's no indoor backup for ${next.title} yet. Take an umbrella, or skip it.`
                              )
                        }
                      />
                      <SheetOption
                        icon="🚫"
                        title="It's closed"
                        onClick={() => apply(simulateClosed(trip, next.id), "Changed your plan", "Nothing to change.")}
                      />
                      <SheetOption icon="⏰" title="I'm running late" onClick={() => setSheet("late")} />
                      <SheetOption
                        icon="😮‍💨"
                        title="I'm tired"
                        onClick={() => apply(simulateTired(trip, dayIndex, next.start), "An easier plan", "Nothing left to change. Rest well!")}
                      />
                    </>
                  )}
                  <SheetOption
                    icon="🆘"
                    title="I'm lost"
                    onClick={() => {
                      setSheet(null);
                      setLost(true);
                    }}
                  />
                </div>
              </>
            ) : (
              <>
                <h2 className="text-3xl font-bold text-teal-950">How late are you?</h2>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  {[30, 60, 90].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        next &&
                        apply(simulateRunningLate(trip, dayIndex, m, next.start), "Moved your day later", "Nothing to change.")
                      }
                      className="h-20 rounded-2xl border-2 border-teal-700 text-2xl font-bold text-teal-800 hover:bg-teal-50"
                    >
                      {m} min
                    </button>
                  ))}
                </div>
              </>
            )}
            <button type="button" onClick={() => setSheet(null)} className="mt-5 h-14 w-full rounded-2xl bg-stone-100 text-xl font-semibold text-stone-800">
              Cancel
            </button>
          </div>
        </div>
      )}

      {lost && (
        <EmergencyCard
          countryCode={trip.countryCode}
          destination={trip.prefs.destination}
          nextPlace={next?.place ?? null}
          onShowDriver={() => next && setDriverFor(next.place)}
          onClose={() => setLost(false)}
        />
      )}
      {/* After the help card, so "Show driver card" opens on top of it. */}
      {driverFor && (
        <DriverCard place={driverFor} city={day.city} countryCode={trip.countryCode} onClose={() => setDriverFor(null)} />
      )}
    </div>
  );
}

function SheetOption({ icon, title, onClick }: { icon: string; title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-16 items-center gap-4 rounded-2xl border-2 border-teal-100 bg-teal-50/60 px-5 text-left text-xl font-semibold text-teal-950 hover:border-teal-500"
    >
      <span className="text-3xl" aria-hidden="true">
        {icon}
      </span>
      {title}
    </button>
  );
}
