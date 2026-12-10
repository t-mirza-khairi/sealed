// THROWAWAY PROTOTYPE — Three structurally different variants of the Sealed Dashboard (`/dashboard`), switchable via `?variant=A|B|C`.

import type { Metadata } from "next";
import { Suspense } from "react";
import { PrototypeDashboardClient } from "./PrototypeDashboardClient";

export const metadata: Metadata = {
  title: "Prototype Dashboard — Sealed",
};

export default function PrototypeDashboardPage() {
  return (
    <Suspense fallback={null}>
      <PrototypeDashboardClient />
    </Suspense>
  );
}
