import { Suspense } from "react";
import PlanStart from "@/components/PlanStart";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <PlanStart />
    </Suspense>
  );
}
