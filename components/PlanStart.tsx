"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useState, type FormEvent } from "react";
import { browser } from "react-dom";

const TOTAL_STEPS = 6;
const MAX_DAYS = 14;
const DRAFT_KEY = "yapanese:draft";

interface Draft {
  destination: string;
  startDate: string;
  endDate: string;
}

function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function parseISO(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function dayCount(start: string, end: string) {
  return Math.round((parseISO(end).getTime() - parseISO(start).getTime()) / 86_400_000) + 1;
}

function niceDate(s: string) {
  return parseISO(s).toLocaleDateString("en-MY", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function loadDraft(): Partial<Draft> {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function saveDraft(d: Draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {
    /* private mode: keep going without saving */
  }
}

export default function PlanStart() {
  const params = useSearchParams();
  const fromHome = params.get("to") ?? "";

  // Reads the saved draft and today's local date, so render only in the browser.
  use(browser("The trip draft is saved in localStorage."));

  // Bring back what was typed last time (the home page choice wins).
  const [draft] = useState(loadDraft);
  const today = todayISO();
  const keepDates = !!draft.startDate && draft.startDate >= today;

  const [destination, setDestination] = useState(fromHome || draft.destination || "");
  const [startDate, setStartDate] = useState(keepDates ? draft.startDate! : "");
  const [endDate, setEndDate] = useState(keepDates ? draft.endDate ?? "" : "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Draft | null>(null);

  const days =
    startDate && endDate && endDate >= startDate ? dayCount(startDate, endDate) : 0;

  function onNext(e: FormEvent) {
    e.preventDefault();
    const place = destination.trim();
    if (!place) return setError("Please type where you want to go.");
    if (!startDate) return setError("Please pick your first day.");
    if (!endDate) return setError("Please pick your last day.");
    if (startDate < today) return setError("Your first day can't be in the past.");
    if (endDate < startDate) return setError("Your last day must be after your first day.");
    if (days > MAX_DAYS) return setError(`Please keep the trip to ${MAX_DAYS} days or fewer.`);
    setError("");
    const draft = { destination: place, startDate, endDate };
    saveDraft(draft);
    setSaved(draft);
  }

  const step = saved ? 2 : 1;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 py-5 sm:px-6">
      <header className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-xl pr-3 text-lg font-medium text-teal-800 hover:text-teal-950"
        >
          ← Home
        </Link>
        <span className="text-lg font-medium text-teal-900/70">
          Step {step} of {TOTAL_STEPS}
        </span>
      </header>

      <div
        className="mt-3 h-3 w-full overflow-hidden rounded-full bg-teal-100"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={TOTAL_STEPS}
        aria-valuenow={step}
      >
        <div
          className="h-full rounded-full bg-teal-600 transition-all duration-500"
          style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
        />
      </div>

      {!saved ? (
        <form
          onSubmit={onNext}
          onChange={() => error && setError("")}
          className="mt-10 flex flex-1 flex-col"
          noValidate
        >
          <h1 className="text-4xl font-bold tracking-tight text-teal-950">
            Where and when?
          </h1>
          <p className="mt-2 text-xl text-teal-900/75">
            Tell us the place and your travel dates.
          </p>

          <label htmlFor="dest" className="mt-8 text-lg font-semibold text-teal-950">
            Where are you going?
          </label>
          <input
            id="dest"
            type="text"
            autoComplete="off"
            placeholder="e.g. Tokyo, Japan"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="mt-2 h-16 rounded-2xl border-2 border-teal-200 bg-white px-5 text-xl text-teal-950 outline-none placeholder:text-teal-900/40 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/15"
          />

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col">
              <label htmlFor="start" className="text-lg font-semibold text-teal-950">
                First day
              </label>
              <input
                id="start"
                type="date"
                min={today}
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate && e.target.value > endDate) setEndDate("");
                }}
                className="mt-2 h-16 rounded-2xl border-2 border-teal-200 bg-white px-5 text-xl text-teal-950 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/15"
              />
            </div>
            <div className="flex flex-col">
              <label htmlFor="end" className="text-lg font-semibold text-teal-950">
                Last day
              </label>
              <input
                id="end"
                type="date"
                min={startDate || today}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-2 h-16 rounded-2xl border-2 border-teal-200 bg-white px-5 text-xl text-teal-950 outline-none focus:border-teal-600 focus:ring-4 focus:ring-teal-600/15"
              />
            </div>
          </div>

          <p className="mt-4 min-h-8 text-xl font-medium text-teal-800" aria-live="polite">
            {days > 0 && `That's ${days} ${days === 1 ? "day" : "days"}.`}
          </p>

          {error && (
            <p
              role="alert"
              className="mt-2 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-lg font-medium text-red-700"
            >
              {error}
            </p>
          )}

          <div className="mt-auto pt-10">
            <button
              type="submit"
              className="h-16 w-full rounded-2xl bg-teal-700 text-xl font-semibold text-white shadow-lg shadow-teal-900/20 transition hover:bg-teal-800 focus:outline-none focus:ring-4 focus:ring-teal-600/30"
            >
              Next →
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-10 flex flex-1 flex-col">
          <h1 className="text-4xl font-bold tracking-tight text-teal-950">Saved!</h1>
          <div className="mt-6 rounded-3xl border border-teal-900/10 bg-white p-6 shadow-sm">
            <p className="text-2xl font-semibold text-teal-950">{saved.destination}</p>
            <p className="mt-2 text-xl text-teal-900/80">
              {niceDate(saved.startDate)} → {niceDate(saved.endDate)}
            </p>
            <p className="mt-1 text-xl text-teal-900/80">
              {dayCount(saved.startDate, saved.endDate)} days
            </p>
          </div>
          <p className="mt-6 rounded-2xl bg-amber-50 px-5 py-4 text-lg text-amber-900">
            The next questions (who&apos;s going, pace, food) are being built.
            Your answers are saved on this device.
          </p>
          <div className="mt-auto flex flex-col gap-3 pt-10">
            <button
              type="button"
              onClick={() => setSaved(null)}
              className="h-16 w-full rounded-2xl border-2 border-teal-700 bg-white text-xl font-semibold text-teal-800 hover:bg-teal-50"
            >
              ← Change these
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
