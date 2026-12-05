import SealedHero from "@/components/sealed-hero/SealedHero";
import { formatHeroSrSummary } from "@/components/sealed-hero/srSummary";
import { generateDemoQrDataUrl } from "@/lib/hero-qr";
import SmoothScroll from "@/lib/smooth-scroll";

export default async function Home() {
  // QR sungguhan dan deskripsi sr-only dibuat di server agar tidak ikut ke bundle awal klien.
  const qrDataUrl = await generateDemoQrDataUrl();
  const srSummary = formatHeroSrSummary();
  return (
    <SmoothScroll>
      <main>
        <SealedHero qrDataUrl={qrDataUrl} srSummary={srSummary} />
      </main>
    </SmoothScroll>
  );
}
