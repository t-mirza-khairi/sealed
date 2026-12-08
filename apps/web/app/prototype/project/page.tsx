// THROWAWAY PROTOTYPE — Three structurally different variants of the Freelancer Project page (`/projects/[id]`), switchable via `?variant=A|B|C`.

import type { Metadata } from "next";
import { Suspense } from "react";
import { PrototypeProjectClient } from "./PrototypeProjectClient";

export const metadata: Metadata = {
  title: "Prototype Halaman Proyek — Sealed",
};

export default function PrototypeProjectPage() {
  return (
    <Suspense fallback={null}>
      <PrototypeProjectClient />
    </Suspense>
  );
}
