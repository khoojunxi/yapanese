import { Suspense } from "react";
import FreshOnNavigate from "@/components/FreshOnNavigate";
import StoredTrip from "@/components/trip/StoredTrip";
import TripView from "@/components/trip/TripView";
import { getTrip } from "@/lib/trips";

function TripLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center text-xl text-teal-800">
      Opening your trip…
    </div>
  );
}

function TripScreen({ id }: { id: string }) {
  // The demo is built in; trips the user made live on their own device.
  const demo = getTrip(id);
  return demo ? <TripView trip={demo} /> : <StoredTrip id={id} />;
}

export default function Page({ params }: PageProps<"/trip/[id]">) {
  return (
    <FreshOnNavigate>
      <Suspense fallback={<TripLoading />}>
        {params.then(({ id }) => (
          <TripScreen id={id} />
        ))}
      </Suspense>
    </FreshOnNavigate>
  );
}
