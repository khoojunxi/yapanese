"use client";

import { animate, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { scoreBand, type ScoreBand } from "@/lib/health";

export const BAND_COLOUR: Record<ScoreBand, string> = {
  good: "#16A34A",
  yellow: "#CA8A04",
  orange: "#EA580C",
  red: "#DC2626",
};

export const BAND_WORDS: Record<ScoreBand, string> = {
  good: "Looking good",
  yellow: "A few things to check",
  orange: "Needs attention",
  red: "Needs work",
};

const SIZE = 136;
const STROKE = 12;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

export default function HealthRing({ score }: { score: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? score : 0);
  const band = scoreBand(score);
  const colour = BAND_COLOUR[band];

  // Count the number up (or down, after fixes) to the new score.
  useEffect(() => {
    const controls = animate(shown, score, {
      duration: reduce ? 0 : 1.2,
      ease: "easeOut",
      onUpdate: (v) => setShown(Math.round(v)),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animate from the current value only when score changes
  }, [score, reduce]);

  return (
    <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }} role="img" aria-label={`Trip health score ${score} out of 100: ${BAND_WORDS[band]}`}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} className="-rotate-90">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="#E7E5E4" strokeWidth={STROKE} />
        <motion.circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          fill="none"
          stroke={colour}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C * (1 - score / 100) }}
          transition={{ duration: reduce ? 0 : 1.2, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-bold leading-none" style={{ color: colour }}>
          {shown}
        </span>
        <span className="mt-1 text-sm font-medium text-stone-500">out of 100</span>
      </div>
    </div>
  );
}
