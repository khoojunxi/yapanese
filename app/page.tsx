import Link from "next/link";
import LandingHero from "@/components/LandingHero";

const STEPS = [
  {
    title: "Tell us your trip",
    body: "Where, when, and how fast you like to go. A few big buttons. No sign-up.",
  },
  {
    title: "We check it for problems",
    body: "Rain, closing days, public holidays and long walks. You get one simple health score.",
  },
  {
    title: "Every stop gets a Plan B",
    body: "Raining? Closed? Tired? Tap once to swap in a nearby backup.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-lg font-bold text-white">
            B
          </span>
          <span className="text-2xl font-bold tracking-tight text-teal-950">
            Yapanese
          </span>
        </Link>
        <Link
          href="/plan"
          className="hidden min-h-11 items-center rounded-xl px-4 text-lg font-semibold text-teal-800 hover:bg-teal-100 sm:inline-flex"
        >
          Plan a trip
        </Link>
      </header>

      <main className="flex-1">
        <LandingHero />

        <section className="border-t border-teal-900/10 bg-white/60">
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 md:py-16">
            <h2 className="text-3xl font-bold tracking-tight text-teal-950">
              How it works
            </h2>
            <ol className="mt-8 grid gap-5 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li
                  key={s.title}
                  className="rounded-3xl border border-teal-900/10 bg-white p-6 shadow-sm"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-700 text-xl font-bold text-white">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-2xl font-semibold text-teal-950">
                    {s.title}
                  </h3>
                  <p className="mt-2 text-lg leading-relaxed text-teal-900/80">
                    {s.body}
                  </p>
                </li>
              ))}
            </ol>

            <div className="mt-10 flex flex-col items-start gap-4 rounded-3xl bg-teal-800 p-6 text-white sm:flex-row sm:items-center sm:justify-between md:p-8">
              <div>
                <p className="text-2xl font-semibold">Ready when you are.</p>
                <p className="mt-1 text-lg text-teal-100">
                  We never ask for your passport, IC or card details.
                </p>
              </div>
              <Link
                href="/plan"
                className="inline-flex h-14 items-center rounded-2xl bg-white px-7 text-xl font-semibold text-teal-800 shadow hover:bg-teal-50"
              >
                Plan a trip →
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-6xl px-4 py-6 text-sm text-teal-900/60 sm:px-6">
        City search by Open-Meteo · Globe imagery: NASA Blue Marble · Built for
        ILMUcode: Jom Bina 2026
      </footer>
    </div>
  );
}
