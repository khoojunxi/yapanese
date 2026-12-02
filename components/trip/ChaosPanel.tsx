"use client";

import { useEffect, useState } from "react";
import type { Trip } from "@/lib/types";
import {
  simulateClosed,
  simulateFlightDelay,
  simulateRain,
  simulateRunningLate,
  simulateTired,
  type SimResult,
} from "@/lib/chaos";
import { clock, shortDate } from "@/lib/format";
import { fromMinutes } from "@/lib/travel";

type Kind = "rain" | "delay" | "late" | "tired" | "closed";

const OPTIONS: { kind: Kind; icon: string; title: string; hint: string }[] = [
  { kind: "rain", icon: "🌧️", title: "Heavy rain", hint: "Outdoor stops switch to indoor backups" },
  { kind: "delay", icon: "✈️", title: "Flight delayed", hint: "Day 1 starts later" },
  { kind: "late", icon: "⏰", title: "Running late", hint: "The rest of the day moves back" },
  { kind: "tired", icon: "😮‍💨", title: "I'm tired", hint: "An easier next stop, fewer extras" },
  { kind: "closed", icon: "🚫", title: "A place is closed", hint: "Swap it for a backup" },
];

const HOURS = Array.from({ length: 14 }, (_, i) => fromMinutes((8 + i) * 60)); // 8:00 … 21:00

const bigBtn =
  "inline-flex h-14 items-center justify-center rounded-2xl bg-teal-700 px-6 text-xl font-semibold text-white hover:bg-teal-800 disabled:opacity-50";
const choiceBtn =
  "inline-flex h-14 min-w-20 items-center justify-center rounded-2xl border-2 border-teal-700 bg-white px-5 text-xl font-semibold text-teal-800 hover:bg-teal-50";
const selectCls =
  "h-14 w-full rounded-2xl border-2 border-teal-200 bg-white px-4 text-xl text-teal-950 focus:border-teal-600 focus:outline-none";

function TimeSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={selectCls}>
      {HOURS.map((h) => (
        <option key={h} value={h}>
          {clock(h)}
        </option>
      ))}
    </select>
  );
}

export interface ChaosPanelProps {
  trip: Trip;
  dayIndex: number;
  onRun: (result: SimResult) => void;
  hidden?: boolean;
}

export default function ChaosPanel({ trip, dayIndex, onRun, hidden = false }: ChaosPanelProps) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Kind | null>(null);
  const [day, setDay] = useState(dayIndex);
  const [from, setFrom] = useState("14:00");
  const [to, setTo] = useState("17:00");
  const [now, setNow] = useState("12:00");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function start() {
    setKind(null);
    setDay(dayIndex);
    setOpen(true);
  }

  function run(result: SimResult) {
    setOpen(false);
    onRun(result);
  }

  if (hidden) return null;

  const daySelect = (
    <div>
      <label htmlFor="sim-day" className="mb-1 block text-lg font-semibold text-teal-950">
        Which day?
      </label>
      <select id="sim-day" value={day} onChange={(e) => setDay(Number(e.target.value))} className={selectCls}>
        {trip.days.map((d, i) => (
          <option key={d.date} value={i}>
            Day {i + 1}: {shortDate(d.date)}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={start}
        className="fixed bottom-5 right-4 z-[900] inline-flex h-16 items-center gap-2 rounded-full bg-amber-500 px-6 text-xl font-bold text-amber-950 shadow-xl shadow-amber-900/25 hover:bg-amber-400 focus:outline-none focus:ring-4 focus:ring-amber-300 sm:right-6"
      >
        ⚡ Simulate a problem
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/40 sm:items-center"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="sim-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="sim-title" className="text-3xl font-bold text-teal-950">
                  {kind ? OPTIONS.find((o) => o.kind === kind)!.title : "Simulate a problem"}
                </h2>
                <p className="mt-1 text-lg text-teal-900/75">
                  See how your plan adapts. Nothing changes until you press <b>Keep</b>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-2xl text-teal-900 hover:bg-stone-100"
              >
                ✕
              </button>
            </div>

            {!kind && (
              <div className="mt-5 grid gap-3">
                {OPTIONS.map((o) => (
                  <button
                    key={o.kind}
                    type="button"
                    onClick={() => setKind(o.kind)}
                    className="flex min-h-16 items-center gap-4 rounded-2xl border-2 border-teal-100 bg-teal-50/50 px-4 py-3 text-left hover:border-teal-500"
                  >
                    <span className="text-3xl" aria-hidden="true">
                      {o.icon}
                    </span>
                    <span>
                      <span className="block text-xl font-semibold text-teal-950">{o.title}</span>
                      <span className="block text-base text-teal-900/70">{o.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}

            {kind === "rain" && (
              <div className="mt-5 grid gap-4">
                {daySelect}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sim-from" className="mb-1 block text-lg font-semibold text-teal-950">From</label>
                    <TimeSelect id="sim-from" value={from} onChange={setFrom} />
                  </div>
                  <div>
                    <label htmlFor="sim-to" className="mb-1 block text-lg font-semibold text-teal-950">Until</label>
                    <TimeSelect id="sim-to" value={to} onChange={setTo} />
                  </div>
                </div>
                <button
                  type="button"
                  className={bigBtn}
                  disabled={to <= from}
                  onClick={() => run(simulateRain(trip, day, from, to))}
                >
                  Make it rain
                </button>
                {to <= from && <p className="text-lg text-red-700">&quot;Until&quot; must be later than &quot;From&quot;.</p>}
              </div>
            )}

            {kind === "delay" && (
              <div className="mt-5">
                <p className="text-lg font-semibold text-teal-950">How late is the flight?</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  {[2, 4, 6].map((h) => (
                    <button key={h} type="button" className={choiceBtn} onClick={() => run(simulateFlightDelay(trip, h))}>
                      {h} hours
                    </button>
                  ))}
                </div>
              </div>
            )}

            {kind === "late" && (
              <div className="mt-5 grid gap-4">
                {daySelect}
                <div>
                  <label htmlFor="sim-now" className="mb-1 block text-lg font-semibold text-teal-950">From what time?</label>
                  <TimeSelect id="sim-now" value={now} onChange={setNow} />
                </div>
                <p className="text-lg font-semibold text-teal-950">How late?</p>
                <div className="flex flex-wrap gap-3">
                  {[30, 60, 90].map((m) => (
                    <button key={m} type="button" className={choiceBtn} onClick={() => run(simulateRunningLate(trip, day, m, now))}>
                      {m} min
                    </button>
                  ))}
                </div>
              </div>
            )}

            {kind === "tired" && (
              <div className="mt-5 grid gap-4">
                {daySelect}
                <div>
                  <label htmlFor="sim-now" className="mb-1 block text-lg font-semibold text-teal-950">From what time?</label>
                  <TimeSelect id="sim-now" value={now} onChange={setNow} />
                </div>
                <button type="button" className={bigBtn} onClick={() => run(simulateTired(trip, day, now))}>
                  I need a rest
                </button>
              </div>
            )}

            {kind === "closed" && (
              <div className="mt-5 grid gap-4">
                {daySelect}
                <p className="text-lg font-semibold text-teal-950">Which place is closed?</p>
                <div className="grid gap-2">
                  {trip.days[day].activities
                    .filter((a) => a.kind !== "rest")
                    .map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => run(simulateClosed(trip, a.id))}
                        className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border-2 border-teal-100 bg-white px-4 py-2 text-left text-lg hover:border-teal-500"
                      >
                        <span className="font-semibold text-teal-950">{a.title}</span>
                        <span className="shrink-0 text-base text-teal-900/60">{clock(a.start)}</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {kind && (
              <button
                type="button"
                onClick={() => setKind(null)}
                className="mt-5 inline-flex h-12 items-center text-lg font-semibold text-teal-800 hover:text-teal-950"
              >
                ← Choose another problem
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
