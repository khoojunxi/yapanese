"use client";

import { useEffect } from "react";
import type { Place } from "@/lib/types";
import { emergencyNumbers, MALAYSIAN_MISSIONS_URL } from "@/lib/today";

/**
 * "I'm lost" (SPEC.md 8.6). Real emergency numbers for the country (only ones we know),
 * a way back to the next stop, and a link to the official Malaysian missions list.
 */
export default function EmergencyCard({
  countryCode,
  destination,
  nextPlace,
  onShowDriver,
  onClose,
}: {
  countryCode: string;
  destination: string;
  nextPlace: Place | null;
  onShowDriver: () => void;
  onClose: () => void;
}) {
  const numbers = emergencyNumbers(countryCode);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Help" className="fixed inset-0 z-[1100] overflow-y-auto bg-white px-5 py-6">
      <h2 className="text-4xl font-bold text-teal-950">Stay calm. You&apos;ll be OK.</h2>
      <p className="mt-2 text-xl text-teal-900/80">Step by step:</p>

      <ol className="mt-5 space-y-4">
        <li className="rounded-3xl bg-teal-50 p-5">
          <p className="text-2xl font-semibold text-teal-950">1. Find where you are</p>
          <a
            href="https://www.google.com/maps"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex h-16 items-center justify-center rounded-2xl bg-teal-700 text-xl font-semibold text-white"
          >
            📍 Open Google Maps
          </a>
        </li>

        {nextPlace && (
          <li className="rounded-3xl bg-teal-50 p-5">
            <p className="text-2xl font-semibold text-teal-950">2. Get to your next stop</p>
            <p className="mt-1 text-lg text-teal-900/80">Show this to a taxi driver: {nextPlace.name}</p>
            <button
              type="button"
              onClick={onShowDriver}
              className="mt-3 h-16 w-full rounded-2xl bg-teal-700 text-xl font-semibold text-white"
            >
              🚕 Show driver card
            </button>
          </li>
        )}

        <li className="rounded-3xl bg-red-50 p-5">
          <p className="text-2xl font-semibold text-red-900">{nextPlace ? "3." : "2."} In an emergency, call</p>
          {numbers.length ? (
            <div className="mt-3 grid gap-3">
              {numbers.map((n) => (
                <a
                  key={n.number + n.label}
                  href={`tel:${n.number}`}
                  className="flex h-16 items-center justify-between rounded-2xl bg-red-600 px-5 text-xl font-semibold text-white"
                >
                  <span>{n.label}</span>
                  <span className="whitespace-nowrap text-2xl font-bold">📞 {n.number}</span>
                </a>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-lg text-red-900">Ask a shop, hotel or police officer for help, or contact the Malaysian embassy.</p>
          )}
        </li>

        <li className="rounded-3xl bg-stone-50 p-5">
          <p className="text-xl font-semibold text-stone-800">Malaysian embassy in {destination.split(",").pop()?.trim() || destination}</p>
          <p className="mt-1 text-lg text-stone-600">Find the official contact details on the Ministry of Foreign Affairs website.</p>
          <a
            href={MALAYSIAN_MISSIONS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex h-14 items-center justify-center rounded-2xl border-2 border-stone-400 text-lg font-semibold text-stone-800"
          >
            🇲🇾 Open kln.gov.my ↗
          </a>
        </li>
      </ol>

      <button
        type="button"
        onClick={onClose}
        className="mt-6 h-16 w-full rounded-2xl bg-stone-100 text-xl font-semibold text-stone-800 hover:bg-stone-200"
      >
        ✕ Close
      </button>
    </div>
  );
}
