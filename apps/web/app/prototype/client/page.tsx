// THROWAWAY PROTOTYPE — Three structurally different variants of the Client project page (`/p/[token]`), switchable via `?variant=A|B|C`.

import type { Metadata } from "next";
import { Suspense } from "react";
import { PrototypeClientView } from "./PrototypeClientView";

export const metadata: Metadata = {
  title: "Prototype Halaman Klien — Sealed",
};

export default function PrototypeClientPage() {
  return (
    <Suspense fallback={null}>
      <PrototypeClientView />
    </Suspense>
  );
}
