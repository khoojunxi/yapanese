import Link from "next/link";
import { Suspense } from "react";
import TripView from "@/components/trip/TripView";
import { getTrip } from "@/lib/trips";

function TripLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center text-xl text-teal-800">
      Opening your trip…
    </div>
  );
}

function TripNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 text-center">
      <h1 className="text-4xl font-bold text-teal-950">We couldn&apos;t find this trip</h1>
      <p className="mt-3 text-xl text-teal-900/75">
        It may have been made on another phone or computer.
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

function TripScreen({ id }: { id: string }) {
  const trip = getTrip(id);
  return trip ? <TripView trip={trip} /> : <TripNotFound />;
}

export default function Page({ params }: PageProps<"/trip/[id]">) {
  return (
    <Suspense fallback={<TripLoading />}>
      {params.then(({ id }) => (
        <TripScreen id={id} />
      ))}
    </Suspense>
  );
}
