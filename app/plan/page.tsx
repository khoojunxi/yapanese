import { Suspense } from "react";
import PlanWizard from "@/components/PlanWizard";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <PlanWizard />
    </Suspense>
  );
}
