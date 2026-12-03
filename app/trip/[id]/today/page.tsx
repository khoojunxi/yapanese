import { Suspense } from "react";
import FreshOnNavigate from "@/components/FreshOnNavigate";
import StoredTrip from "@/components/trip/StoredTrip";
import TodayView from "@/components/today/TodayView";
import { getTrip } from "@/lib/trips";

function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center text-xl text-teal-800">
      Opening today…
    </div>
  );
}

function TodayScreen({ id }: { id: string }) {
  const demo = getTrip(id);
  return demo ? <TodayView trip={demo} /> : <StoredTrip id={id} view="today" />;
}

export default function Page({ params }: PageProps<"/trip/[id]/today">) {
  return (
    <FreshOnNavigate>
      <Suspense fallback={<Loading />}>
        {params.then(({ id }) => (
          <TodayScreen id={id} />
        ))}
      </Suspense>
    </FreshOnNavigate>
  );
}
