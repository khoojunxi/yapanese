"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { GlobeTarget } from "./Globe";
import GlobePlaceholder from "./GlobePlaceholder";

const Globe = dynamic(() => import("./Globe"), {
  ssr: false,
  loading: GlobePlaceholder,
});

const POPULAR = ["Tokyo", "Osaka", "Kyoto", "Sapporo"];

// Open-Meteo city search (free, no key). Used only to spin the globe;
// if it fails we still go to the plan page.
async function findCity(name: string): Promise<GlobeTarget | null> {
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
      name.split(",")[0].trim()
    )}&count=10&format=json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const data = await res.json();
    // Japan first: prefer a Japanese match when there is one (e.g. "Nara").
    const results: { latitude: number; longitude: number; country_code?: string }[] = data?.results ?? [];
    const hit = results.find((r) => r.country_code === "JP") ?? results[0];
    return hit ? { lat: hit.latitude, lng: hit.longitude } : null;
  } catch {
    return null;
  }
}

export default function LandingHero() {
  const router = useRouter();
  const [destination, setDestination] = useState("");
  const [target, setTarget] = useState<GlobeTarget | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const place = destination.trim();
    if (!place) {
      router.push("/plan");
      return;
    }
    setBusy(true);
    const spot = await findCity(place);
    if (spot) {
      setTarget(spot);
      await new Promise((r) => setTimeout(r, 1400));
    }
    router.push(`/plan?to=${encodeURIComponent(place)}`);
    // Next.js keeps this page alive in the background; reset it so it isn't stuck on
    // "Finding it…" (and still pointing at the old city) when you come back.
    setBusy(false);
    setTarget(null);
  }

  return (
    <section className="mx-auto grid w-full max-w-6xl items-center gap-6 px-4 pb-10 pt-4 sm:px-6 md:grid-cols-[1.05fr_1fr] md:gap-10 md:pb-16 md:pt-10">
      <div>
        <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-teal-100 px-3 py-1 text-base font-medium text-teal-800">
          <span className="h-2 w-2 rounded-full bg-teal-600" />
          Travel Japan on your own, with a backup ready
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight text-teal-950 sm:text-5xl lg:text-6xl">
          Every plan has a Plan&nbsp;B.
        </h1>
        <p className="mt-4 max-w-xl text-xl leading-relaxed text-teal-900/80">
          Plan your Japan trip in a few taps. We check it for problems and prepare backups
          before you leave.
        </p>

        <form onSubmit={onSubmit} className="mt-8 max-w-xl">
          <label
            htmlFor="destination"
            className="mb-2 block text-lg font-semibold text-teal-950"
          >
            Where in Japan do you want to go?
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="destination"
              type="text"
              autoComplete="off"
              placeholder="e.g. Tokyo, Osaka, Kyoto"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="h-16 w-full rounded-2xl sm:flex-1 border-2 border-teal-200 bg-white px-5 text-xl text-teal-950 shadow-sm outline-none placeholder:text-teal-900/40 focus:border-teal-600 focus:ring-4 focus:ring-teal-600/15"
            />
            <button
              type="submit"
              disabled={busy}
              className="h-16 shrink-0 rounded-2xl bg-teal-700 px-8 text-xl font-semibold text-white shadow-lg shadow-teal-900/20 transition hover:bg-teal-800 focus:outline-none focus:ring-4 focus:ring-teal-600/30 disabled:opacity-70"
            >
              {busy ? "Finding it…" : "Plan a trip →"}
            </button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-base text-teal-900/70">Popular:</span>
            {POPULAR.map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => setDestination(city)}
                className="min-h-11 rounded-full border border-teal-200 bg-white px-4 text-base font-medium text-teal-800 transition hover:border-teal-500 hover:bg-teal-50"
              >
                {city}
              </button>
            ))}
          </div>
          <Link
            href="/trip/demo"
            className="mt-6 inline-flex h-14 items-center gap-2 rounded-2xl border-2 border-teal-700 bg-white px-6 text-lg font-semibold text-teal-800 transition hover:bg-teal-50"
          >
            👀 See a demo trip: Tokyo, 5 days
          </Link>
        </form>
      </div>

      <div className="mx-auto w-full max-w-[340px] sm:max-w-[440px] md:max-w-[560px]">
        <Globe target={target} />
      </div>
    </section>
  );
}
