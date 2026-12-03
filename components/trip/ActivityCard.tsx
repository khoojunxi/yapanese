"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import type { Activity, HealthIssue, HourWeather, PlanBKind, RuleId, TripPrefs } from "@/lib/types";
import { duration, rainChance, timeRange, weatherIcon } from "@/lib/format";
import { mapsLink, travelLeg } from "@/lib/travel";

const KIND_ORDER: PlanBKind[] = ["rain", "closed", "tired", "late"];

const BACKUP_LABEL: Record<PlanBKind, string> = {
  rain: "🌧️ Rain",
  closed: "🚫 Closed",
  tired: "😮‍💨 Tired",
  late: "⏰ Late",
};

const BACKUP_WHEN: Record<PlanBKind, string> = {
  rain: "If it rains",
  closed: "If it's closed",
  tired: "If you're tired",
  late: "If you're running late",
};

const ISSUE_LABEL: Partial<Record<RuleId, string>> = {
  CLOSED: "🚫 Closed then",
  RAIN_OUTDOOR: "🌧️ Rain likely",
  TIGHT_TRANSFER: "⏱️ Not enough time to get here",
  LATE_RETURN: "🌙 Ends late",
  EARLY_START: "⏰ Starts early",
  HEAT: "🥵 Very hot",
};

// Which backup to open first when a card has a problem.
const KIND_FOR_RULE: Partial<Record<RuleId, PlanBKind>> = {
  RAIN_OUTDOOR: "rain",
  HEAT: "rain",
  CLOSED: "closed",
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
  pace: TripPrefs["pace"];
  city?: string; // for Google Maps search when a place isn't verified
  weather?: HourWeather;
  issues?: HealthIssue[];
  active: boolean;
  flash?: boolean; // just changed by a fix: glow amber for a moment
  replacedTitle?: string; // the original stop this Plan B replaced
  onHover: (id: string | null) => void;
  onUseBackup: (kind: PlanBKind) => void;
  canChange?: boolean; // false while a simulation is on screen
}

export default function ActivityCard({
  activity: a,
  number,
  pace,
  city,
  weather,
  issues = [],
  active,
  flash = false,
  replacedTitle,
  onHover,
  onUseBackup,
  canChange = true,
}: ActivityCardProps) {
  const reduce = useReducedMotion();
  const backups = KIND_ORDER.filter((k) => a.planB?.[k]);
  const suggested = issues.map((i) => KIND_FOR_RULE[i.rule]).find((k) => k && a.planB?.[k]);
  const [flipped, setFlipped] = useState(false);
  const [kind, setKind] = useState<PlanBKind | undefined>(suggested ?? backups[0]);
  const shownKind = kind && a.planB?.[kind] ? kind : backups[0];

  const rain = rainChance(weather);
  const hasRed = issues.some((i) => i.severity === "red");
  const idleBorder = hasRed ? "border-red-300" : issues.length ? "border-orange-300" : "border-teal-900/10";

  const flip = {
    initial: { rotateY: reduce ? 0 : 90, opacity: 0 },
    animate: { rotateY: 0, opacity: 1 },
    exit: { rotateY: reduce ? 0 : -90, opacity: 0 },
    transition: { duration: reduce ? 0 : 0.22, ease: "easeInOut" as const },
  };

  return (
    <article
      id={`act-${a.id}`}
      onMouseEnter={() => onHover(a.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(a.id)}
      style={{ perspective: 1200 }}
      className={`scroll-mt-24 rounded-3xl border p-5 shadow-sm transition-colors duration-700 sm:p-6 ${
        flipped ? "bg-teal-50" : flash ? "bg-amber-50" : "bg-white"
      } ${active || flash ? "border-amber-400 ring-4 ring-amber-200/60" : flipped ? "border-teal-400" : idleBorder}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {!flipped || !shownKind ? (
          <motion.div key="front" {...flip} className="flex items-start gap-4">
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
                  href={mapsLink(a.place, city)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 items-center gap-2 rounded-2xl bg-teal-700 px-5 text-lg font-semibold text-white hover:bg-teal-800"
                >
                  Directions ↗
                </a>
                {backups.length > 0 && canChange && (
                  <button
                    type="button"
                    onClick={() => {
                      setKind(suggested ?? backups[0]);
                      setFlipped(true);
                    }}
                    className="inline-flex h-12 items-center gap-2 rounded-2xl border-2 border-teal-700 bg-white px-5 text-lg font-semibold text-teal-800 hover:bg-teal-50"
                  >
                    🔄 See Plan B
                  </button>
                )}
              </div>
              {backups.length > 0 && (
                <p className="mt-2 text-base text-teal-900/65">
                  Backup ready: {backups.map((k) => BACKUP_LABEL[k]).join(" · ")}
                </p>
              )}
            </div>
          </motion.div>
        ) : (
          <PlanBBack
            key="back"
            motionProps={flip}
            original={a}
            kinds={backups}
            kind={shownKind}
            pace={pace}
            onKind={setKind}
            onBack={() => setFlipped(false)}
            onUse={() => {
              setFlipped(false);
              onUseBackup(shownKind);
            }}
          />
        )}
      </AnimatePresence>
    </article>
  );
}

interface PlanBBackProps {
  motionProps: object;
  original: Activity;
  kinds: PlanBKind[];
  kind: PlanBKind;
  pace: TripPrefs["pace"];
  onKind: (k: PlanBKind) => void;
  onBack: () => void;
  onUse: () => void;
}

function PlanBBack({ motionProps, original, kinds, kind, pace, onKind, onBack, onUse }: PlanBBackProps) {
  const alt = original.planB![kind]!;
  const leg = travelLeg(original.place, alt.place, pace);
  const away =
    leg.km < 0.05
      ? "In the same place"
      : leg.mode === "walk"
        ? `About ${leg.minutes} min walk from ${original.place.name}`
        : `About ${leg.minutes} min by train or taxi from ${original.place.name}`;

  return (
    <motion.div {...motionProps}>
      <p className="text-base font-semibold uppercase tracking-wide text-teal-700">Plan B</p>
      <p className="text-lg text-teal-900/75">
        Instead of <span className="font-semibold text-teal-950">{original.title}</span>
      </p>

      {kinds.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Choose a backup">
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={k === kind}
              onClick={() => onKind(k)}
              className={`min-h-11 rounded-full border-2 px-4 text-lg font-semibold transition ${
                k === kind ? "border-teal-700 bg-teal-700 text-white" : "border-teal-200 bg-white text-teal-800 hover:border-teal-500"
              }`}
            >
              {BACKUP_LABEL[k]}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-2xl border border-teal-900/10 bg-white p-4 sm:p-5">
        <p className="text-base font-semibold text-teal-700">{BACKUP_WHEN[kind]}</p>
        <h3 className="mt-1 text-2xl font-bold leading-snug text-teal-950">{alt.title}</h3>
        {alt.place.localName && alt.place.localName !== alt.place.name && (
          <p className="mt-0.5 text-base text-teal-900/60">
            {alt.place.name} · <span lang="ja">{alt.place.localName}</span>
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Chip>{alt.indoor ? "🏠 Indoor" : "🌳 Outdoor"}</Chip>
          <Chip>⏱️ {duration(alt.durationMin)}</Chip>
          {!alt.place.verified && <Chip tone="amber">⚠️ Location not verified, please check</Chip>}
        </div>
        <p className="mt-3 text-lg leading-relaxed text-teal-950/80">{alt.description}</p>
        <p className="mt-2 text-base text-teal-900/70">📍 {away} (estimate)</p>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onUse}
          className="inline-flex h-14 items-center justify-center rounded-2xl bg-teal-700 px-6 text-xl font-semibold text-white hover:bg-teal-800"
        >
          ✅ Use this instead
        </button>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-14 items-center justify-center rounded-2xl border-2 border-teal-700 bg-white px-6 text-lg font-semibold text-teal-800 hover:bg-teal-50"
        >
          ← Keep original
        </button>
      </div>
    </motion.div>
  );
}
