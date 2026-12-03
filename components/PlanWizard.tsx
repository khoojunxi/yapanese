"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useRef, useState, type FormEvent, type ReactNode } from "react";
import { browser } from "react-dom";
import type { Day, Lang, Trip, TripPrefs } from "@/lib/types";
import { PACE_DEFAULTS, tripDates, type GenerateDayRequest, type TripContext } from "@/lib/plan";
import { useTrips } from "@/lib/store";

const TOTAL_STEPS = 6;
const MAX_DAYS = 14;
const DRAFT_KEY = "yapanese:draft";

const DIETS = ["No beef", "No pork", "Halal", "Vegetarian", "No spicy food"];
const INTERESTS = ["Food", "Markets", "Temples & shrines", "Museums", "Shopping", "Gardens & nature", "City views", "History"];
const PACES: { id: TripPrefs["pace"]; title: string; text: string }[] = [
  { id: "relaxed", title: "🐢 Relaxed", text: "About 4 stops a day, a midday rest, home by 9 pm." },
  { id: "normal", title: "🚶 Normal", text: "About 5 stops a day, out from 8:30 am." },
  { id: "packed", title: "🏃 Packed", text: "Up to 6 stops a day. See as much as possible." },
];
const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "ms", label: "Bahasa Melayu" },
  { id: "zh", label: "中文" },
];

interface Draft {
  destination: string;
  startDate: string;
  endDate: string;
  travellers: number;
  pace: TripPrefs["pace"];
  diet: string[];
  dietNote: string;
  interests: string[];
  outputLang: Lang;
}

const EMPTY: Draft = {
  destination: "",
  startDate: "",
  endDate: "",
  travellers: 1,
  pace: "relaxed",
  diet: [],
  dietNote: "",
  interests: [],
  outputLang: "en",
};

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dayCount(start: string, end: string) {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
}

function loadDraft(): Draft {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{}") };
  } catch {
    return EMPTY;
  }
}

function saveDraft(d: Draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {
    /* private mode: keep going without saving */
  }
}

// ---------- small UI pieces ----------

const primaryBtn =
  "h-16 w-full rounded-2xl bg-teal-700 text-xl font-semibold text-white shadow-lg shadow-teal-900/20 transition hover:bg-teal-800 focus:outline-none focus:ring-4 focus:ring-teal-600/30 disabled:opacity-50";
const inputCls =
  "mt-2 h-16 w-full rounded-2xl border-2 border-teal-200 bg-white px-5 text-xl text-teal-950 outline-none placeholder:text-teal-900/40 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/15";

function Choice({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-14 rounded-2xl border-2 px-5 py-3 text-left text-xl font-semibold transition ${
        selected ? "border-teal-700 bg-teal-700 text-white" : "border-teal-200 bg-white text-teal-900 hover:border-teal-500"
      }`}
    >
      {children}
    </button>
  );
}

function StepShell({
  step,
  title,
  hint,
  onBack,
  children,
  footer,
}: {
  step: number;
  title: string;
  hint?: string;
  onBack: () => void;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 py-5 sm:px-6">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-11 items-center pr-3 text-lg font-medium text-teal-800 hover:text-teal-950"
        >
          ← {step === 1 ? "Home" : "Back"}
        </button>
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
        <div className="h-full rounded-full bg-teal-600 transition-all duration-500" style={{ width: `${(step / TOTAL_STEPS) * 100}%` }} />
      </div>
      <h1 className="mt-10 text-4xl font-bold tracking-tight text-teal-950">{title}</h1>
      {hint && <p className="mt-2 text-xl text-teal-900/75">{hint}</p>}
      <div className="mt-8 flex-1">{children}</div>
      <div className="pt-10">{footer}</div>
    </div>
  );
}

// ---------- creating the trip ----------

type DayStatus = "waiting" | "planning" | "done" | "failed";

interface Progress {
  dates: string[];
  status: DayStatus[];
  message: string;
  fatal: string | null; // e.g. no AI key: stop and explain
}

async function fetchContext(d: Draft): Promise<TripContext> {
  try {
    const q = new URLSearchParams({ destination: d.destination, start: d.startDate, end: d.endDate });
    const res = await fetch(`/api/context?${q}`);
    if (res.ok) return (await res.json()) as TripContext;
  } catch {
    /* fall through */
  }
  return { city: null, weather: null, holidays: [] };
}

async function fetchDay(body: GenerateDayRequest): Promise<{ day?: Day; error?: string; code?: string }> {
  try {
    const res = await fetch("/api/generate-day", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch {
    return { error: "We couldn't reach the planner. Check your internet and try again.", code: "network" };
  }
}

function prefsFrom(d: Draft): TripPrefs {
  const diet = [...d.diet.map((x) => x.toLowerCase()), ...(d.dietNote.trim() ? [d.dietNote.trim().slice(0, 60)] : [])];
  return {
    destination: d.destination.trim(),
    startDate: d.startDate,
    endDate: d.endDate,
    travellers: d.travellers,
    pace: d.pace,
    ...PACE_DEFAULTS[d.pace],
    diet,
    interests: d.interests.map((x) => x.toLowerCase()),
    outputLang: d.outputLang,
  };
}

// ---------- the wizard ----------

/**
 * Next.js keeps visited pages alive in the background (React Activity), so without a key
 * the form would come back showing old answers (e.g. "Seoul" after picking Osaka).
 * A new key on every fresh visit, or a new city from the home page, starts the form fresh;
 * browser Back still restores it.
 */
export default function PlanWizard() {
  const { bfcacheId } = useRouter();
  const to = useSearchParams().get("to") ?? "";
  return <PlanWizardForm key={`${bfcacheId}:${to}`} />;
}

function PlanWizardForm() {
  // Reads the saved draft and today's date, so render only in the browser.
  use(browser("The trip draft is saved in localStorage."));
  const router = useRouter();
  const params = useSearchParams();
  const saveTrip = useTrips((s) => s.save);
  const fromHome = params.get("to") ?? "";

  const today = todayISO();
  const [draft, setDraft] = useState<Draft>(() => {
    const d = loadDraft();
    const keepDates = d.startDate >= today;
    return {
      ...d,
      destination: fromHome || d.destination,
      startDate: keepDates ? d.startDate : "",
      endDate: keepDates ? d.endDate : "",
    };
  });
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  // Kept between "Try again" presses so finished days aren't planned twice.
  const pendingDays = useRef<(Day | null)[] | null>(null);

  function update(patch: Partial<Draft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    saveDraft(next);
    setError("");
  }

  function back() {
    if (step === 1) router.push("/");
    else setStep(step - 1);
  }

  const days = draft.startDate && draft.endDate && draft.endDate >= draft.startDate ? dayCount(draft.startDate, draft.endDate) : 0;

  function nextFromWhere(e: FormEvent) {
    e.preventDefault();
    if (!draft.destination.trim()) return setError("Please type where you want to go.");
    if (!draft.startDate) return setError("Please pick your first day.");
    if (!draft.endDate) return setError("Please pick your last day.");
    if (draft.startDate < today) return setError("Your first day can't be in the past.");
    if (draft.endDate < draft.startDate) return setError("Your last day must be after your first day.");
    if (days > MAX_DAYS) return setError(`Please keep the trip to ${MAX_DAYS} days or fewer.`);
    setError("");
    setStep(2);
  }

  async function create(retryOnly?: number[]) {
    const prefs = prefsFrom(draft);
    const dates = tripDates(prefs.startDate, prefs.endDate);
    let state: Progress = {
      dates,
      status: dates.map((_, i) => (retryOnly && !retryOnly.includes(i) ? "done" : "waiting")),
      message: "Finding your destination…",
      fatal: null,
    };
    setProgress(state);
    const set = (patch: Partial<Progress>) => {
      state = { ...state, ...patch };
      setProgress(state);
    };

    const ctx = await fetchContext(draft);
    if (!ctx.city) {
      set({ fatal: `We couldn't find "${prefs.destination}". Please check the spelling and try again.` });
      return;
    }
    set({ message: "Planning your days…" });

    const results: (Day | null)[] = dates.map(() => null);
    const prior = retryOnly ? pendingDays.current : null;
    if (prior) prior.forEach((d, i) => (results[i] = d));

    // One day after another, so each day knows which places are already used
    // (planning all days at once gave every day the same famous sights).
    for (const [i, date] of dates.entries()) {
      if (retryOnly && !retryOnly.includes(i)) continue;
      if (state.fatal) break;
      set({ status: state.status.map((s, j) => (j === i ? "planning" : s)) });
      const avoid = results.flatMap((d) => d?.activities.map((a) => a.place.name) ?? []);
      const body: GenerateDayRequest = {
        prefs,
        dayIndex: i,
        totalDays: dates.length,
        date,
        city: ctx.city!.name,
        centre: { lat: ctx.city!.lat, lon: ctx.city!.lon },
        avoid,
        countryCode: ctx.city!.countryCode,
      };
      let r = await fetchDay(body);
      // The AI sometimes gives an unusable answer; quietly try once more before showing a problem.
      if (!r.day && r.code !== "no_key" && r.code !== "bad_key" && r.code !== "quota") r = await fetchDay(body);
      if (r.day) {
        results[i] = r.day;
        set({ status: state.status.map((s, j) => (j === i ? "done" : s)) });
      } else {
        set({ status: state.status.map((s, j) => (j === i ? "failed" : s)) });
        if (r.code === "no_key" || r.code === "bad_key" || r.code === "quota") set({ fatal: r.error ?? "The trip planner isn't available." });
      }
    }
    pendingDays.current = results;

    if (state.fatal) return;
    if (results.every(Boolean)) finish(results as Day[], ctx);
    else set({ message: "Some days couldn't be planned." });
  }

  function finish(daysDone: Day[], ctx: TripContext) {
    const prefs = prefsFrom(draft);
    const trip: Trip = {
      id: `t-${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
      prefs: { ...prefs, destination: ctx.city ? `${ctx.city.name}, ${ctx.city.country}` : prefs.destination },
      countryCode: ctx.city?.countryCode ?? "",
      centre: { lat: ctx.city?.lat ?? 0, lon: ctx.city?.lon ?? 0 },
      days: daysDone,
      ...(ctx.weather ? { weather: ctx.weather } : {}),
      holidays: ctx.holidays,
    };
    saveTrip(trip);
    router.push(`/trip/${trip.id}`);
  }

  // ---------- creating screen ----------
  if (progress) {
    const done = progress.status.filter((s) => s === "done").length;
    const failed = progress.status.map((s, i) => (s === "failed" ? i : -1)).filter((i) => i >= 0);
    const busy = progress.status.some((s) => s === "planning" || s === "waiting") && !progress.fatal;
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-4 py-10 sm:px-6">
        <h1 className="text-4xl font-bold tracking-tight text-teal-950">
          {progress.fatal ? "We couldn't plan this trip" : busy ? "Creating your trip…" : "Almost there"}
        </h1>
        <p className="mt-2 text-xl text-teal-900/75" aria-live="polite">
          {progress.fatal ?? `${progress.message} ${done} of ${progress.dates.length} days ready.`}
        </p>
        {!progress.fatal && (
          <div className="mt-6 h-3 w-full overflow-hidden rounded-full bg-teal-100">
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-500"
              style={{ width: `${Math.max(5, (done / progress.dates.length) * 100)}%` }}
            />
          </div>
        )}
        <ul className="mt-8 space-y-3">
          {progress.dates.map((d, i) => {
            const s = progress.status[i];
            return (
              <li key={d} className="flex items-center justify-between rounded-2xl border border-teal-900/10 bg-white px-5 py-4 text-xl">
                <span className="font-semibold text-teal-950">Day {i + 1}</span>
                <span className={s === "failed" ? "text-red-700" : s === "done" ? "text-green-700" : "text-teal-800"}>
                  {s === "done" ? "✅ Ready" : s === "failed" ? "⚠️ Not planned" : s === "planning" ? `Planning Day ${i + 1}…` : "Waiting…"}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto flex flex-col gap-3 pt-10">
          {!busy && failed.length > 0 && !progress.fatal && (
            <button type="button" className={primaryBtn} onClick={() => create(failed)}>
              Try again for {failed.length === 1 ? `Day ${failed[0] + 1}` : `${failed.length} days`}
            </button>
          )}
          {!busy && (
            <>
              <Link
                href="/trip/demo"
                className="flex h-16 items-center justify-center rounded-2xl border-2 border-teal-700 bg-white text-xl font-semibold text-teal-800 hover:bg-teal-50"
              >
                See the demo trip instead
              </Link>
              <button
                type="button"
                onClick={() => {
                  setProgress(null);
                  setStep(1);
                }}
                className="inline-flex h-12 items-center justify-center text-lg font-semibold text-teal-800"
              >
                ← Change my answers
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  // ---------- steps ----------
  if (step === 1) {
    return (
      <StepShell
        step={1}
        title="Where and when?"
        hint="Pick a place in Japan and your travel dates."
        onBack={back}
        footer={
          <button type="submit" form="where" className={primaryBtn}>
            Next →
          </button>
        }
      >
        <form id="where" onSubmit={nextFromWhere} noValidate className="flex flex-col">
          <label htmlFor="dest" className="text-lg font-semibold text-teal-950">
            Where in Japan?
          </label>
          <input
            id="dest"
            type="text"
            autoComplete="off"
            placeholder="e.g. Tokyo, Osaka, Kyoto"
            value={draft.destination}
            onChange={(e) => update({ destination: e.target.value })}
            className={inputCls}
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
                value={draft.startDate}
                onChange={(e) =>
                  update({
                    startDate: e.target.value,
                    ...(draft.endDate && e.target.value > draft.endDate ? { endDate: "" } : {}),
                  })
                }
                className={inputCls}
              />
            </div>
            <div className="flex flex-col">
              <label htmlFor="end" className="text-lg font-semibold text-teal-950">
                Last day
              </label>
              <input
                id="end"
                type="date"
                min={draft.startDate || today}
                value={draft.endDate}
                onChange={(e) => update({ endDate: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <p className="mt-4 min-h-8 text-xl font-medium text-teal-800" aria-live="polite">
            {days > 0 && `That's ${days} ${days === 1 ? "day" : "days"}.`}
          </p>
          {error && (
            <p role="alert" className="mt-2 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-lg font-medium text-red-700">
              {error}
            </p>
          )}
        </form>
      </StepShell>
    );
  }

  const next = (
    <button type="button" className={primaryBtn} onClick={() => setStep(step + 1)}>
      Next →
    </button>
  );

  if (step === 2) {
    return (
      <StepShell step={2} title="Who's going?" hint="Count everyone, including you." onBack={back} footer={next}>
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Choice key={n} selected={draft.travellers === n} onClick={() => update({ travellers: n })}>
              <span className="block text-center text-2xl">{n === 6 ? "6+" : n}</span>
            </Choice>
          ))}
        </div>
      </StepShell>
    );
  }

  if (step === 3) {
    return (
      <StepShell step={3} title="How busy should each day be?" onBack={back} footer={next}>
        <div className="grid gap-3">
          {PACES.map((p) => (
            <Choice key={p.id} selected={draft.pace === p.id} onClick={() => update({ pace: p.id })}>
              <span className="block">{p.title}</span>
              <span className={`mt-1 block text-lg font-normal ${draft.pace === p.id ? "text-teal-50" : "text-teal-900/70"}`}>
                {p.text}
              </span>
            </Choice>
          ))}
        </div>
      </StepShell>
    );
  }

  if (step === 4) {
    return (
      <StepShell step={4} title="Anything about food?" hint="Pick any that apply. You can skip this." onBack={back} footer={next}>
        <div className="flex flex-wrap gap-3">
          {DIETS.map((x) => (
            <Choice
              key={x}
              selected={draft.diet.includes(x)}
              onClick={() => update({ diet: draft.diet.includes(x) ? draft.diet.filter((y) => y !== x) : [...draft.diet, x] })}
            >
              {x}
            </Choice>
          ))}
        </div>
        <label htmlFor="diet-note" className="mt-8 block text-lg font-semibold text-teal-950">
          Anything else? (optional)
        </label>
        <input
          id="diet-note"
          type="text"
          maxLength={60}
          placeholder="e.g. no seafood"
          value={draft.dietNote}
          onChange={(e) => update({ dietNote: e.target.value })}
          className={inputCls}
        />
      </StepShell>
    );
  }

  if (step === 5) {
    return (
      <StepShell step={5} title="What do you enjoy?" hint="Pick a few. We'll plan around them." onBack={back} footer={next}>
        <div className="flex flex-wrap gap-3">
          {INTERESTS.map((x) => (
            <Choice
              key={x}
              selected={draft.interests.includes(x)}
              onClick={() =>
                update({ interests: draft.interests.includes(x) ? draft.interests.filter((y) => y !== x) : [...draft.interests, x] })
              }
            >
              {x}
            </Choice>
          ))}
        </div>
      </StepShell>
    );
  }

  return (
    <StepShell
      step={6}
      title="Which language for your plan?"
      hint="Descriptions and tips will be written in this language."
      onBack={back}
      footer={
        <button type="button" className={primaryBtn} onClick={() => create()}>
          ✨ Create my trip
        </button>
      }
    >
      <div className="grid gap-3">
        {LANGS.map((l) => (
          <Choice key={l.id} selected={draft.outputLang === l.id} onClick={() => update({ outputLang: l.id })}>
            {l.label}
          </Choice>
        ))}
      </div>
    </StepShell>
  );
}
