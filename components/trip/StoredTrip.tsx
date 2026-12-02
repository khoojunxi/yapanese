"use client";

import Link from "next/link";
import { use } from "react";
import { browser } from "react-dom";
import { useTrips } from "@/lib/store";
import TodayView from "../today/TodayView";
import TripView from "./TripView";

/** A trip the user made on this device (saved in localStorage). */
export default function StoredTrip({ id, view = "plan" }: { id: string; view?: "plan" | "today" }) {
  use(browser("Trips are saved in this device's localStorage."));
  const trip = useTrips((s) => s.trips[id]);
  const save = useTrips((s) => s.save);

  if (!trip) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 text-center">
        <h1 className="text-4xl font-bold text-teal-950">We couldn&apos;t find this trip</h1>
        <p className="mt-3 text-xl text-teal-900/75">
          Trips are saved on the phone or computer they were made on. It may have been made on another device.
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <Link
            href="/plan"
            className="flex h-16 items-center justify-center rounded-2xl bg-teal-700 text-xl font-semibold text-white hover:bg-teal-800"
          >
            Plan a new trip
          </Link>
          <Link
            href="/trip/demo"
            className="flex h-16 items-center justify-center rounded-2xl border-2 border-teal-700 bg-white text-xl font-semibold text-teal-800 hover:bg-teal-50"
          >
            See a demo trip
          </Link>
        </div>
      </main>
    );
  }
  return view === "today" ? <TodayView trip={trip} onSave={save} /> : <TripView trip={trip} onSave={save} />;
}
