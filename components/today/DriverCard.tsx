"use client";

import { useEffect } from "react";
import type { Place } from "@/lib/types";
import { mapsLink } from "@/lib/travel";
import { speechLang } from "@/lib/today";

/** Full-screen card to show a taxi driver (SPEC.md 8.5): local name and address, very large. */
export default function DriverCard({
  place,
  city,
  countryCode,
  onClose,
}: {
  place: Place;
  city?: string;
  countryCode: string;
  onClose: () => void;
}) {
  const local = place.localName || place.name;
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (canSpeak) window.speechSynthesis.cancel();
    };
  }, [onClose, canSpeak]);

  function speak() {
    const u = new SpeechSynthesisUtterance(local);
    u.lang = speechLang(countryCode);
    u.rate = 0.85;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Driver card" className="fixed inset-0 z-[1100] flex flex-col overflow-y-auto bg-white px-5 py-6">
      <p className="text-lg font-semibold text-stone-500">Please take me here:</p>
      <p className="mt-4 break-words text-5xl font-bold leading-tight text-black sm:text-6xl" lang="und">
        {local}
      </p>
      {place.localAddress && (
        <p className="mt-6 break-words text-2xl leading-snug text-stone-800 sm:text-3xl">{place.localAddress}</p>
      )}
      <p className="mt-6 text-xl text-stone-500">{place.name}</p>
      {!place.verified && (
        <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-lg text-amber-900">
          ⚠️ This location is not verified. Please check with the driver.
        </p>
      )}
      <div className="mt-auto grid gap-3 pt-8">
        {canSpeak && (
          <button
            type="button"
            onClick={speak}
            className="h-16 rounded-2xl bg-teal-700 text-xl font-semibold text-white hover:bg-teal-800"
          >
            🔊 Read it aloud
          </button>
        )}
        <a
          href={mapsLink(place, city)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-16 items-center justify-center rounded-2xl border-2 border-teal-700 text-xl font-semibold text-teal-800"
        >
          🗺️ Show on Google Maps
        </a>
        <button
          type="button"
          onClick={onClose}
          className="h-16 rounded-2xl bg-stone-100 text-xl font-semibold text-stone-800 hover:bg-stone-200"
        >
          ✕ Close
        </button>
      </div>
    </div>
  );
}
