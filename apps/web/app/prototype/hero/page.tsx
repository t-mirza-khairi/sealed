// THROWAWAY PROTOTYPE — Varian hero 3D (`/prototype/hero?variant=B|C|A`), selaras Light Mode `/login` & `DESIGN.md`.

import type { Metadata } from "next";
import { Suspense } from "react";
import { formatHeroSrSummary } from "@/components/sealed-hero/srSummary";
import { generateDemoQrDataUrl } from "@/lib/hero-qr";
import SmoothScroll from "@/lib/smooth-scroll";
import { PrototypeHeroClient } from "./PrototypeHeroClient";

export const metadata: Metadata = {
  title: "Prototype Hero 3D — Sealed",
};

export default async function PrototypeHeroPage() {
  const qrDataUrl = await generateDemoQrDataUrl();
  const srSummary = formatHeroSrSummary();
  return (
    <SmoothScroll>
      <main>
        <Suspense fallback={null}>
          <PrototypeHeroClient qrDataUrl={qrDataUrl} srSummary={srSummary} />
        </Suspense>
      </main>
    </SmoothScroll>
  );
}
