import SealedHero from "@/components/sealed-hero/SealedHero";
import { generateDemoQrDataUrl } from "@/lib/hero-qr";
import SmoothScroll from "@/lib/smooth-scroll";

export default async function Home() {
  // QR sungguhan dibuat di server: library qrcode tidak ikut ke bundle klien.
  const qrDataUrl = await generateDemoQrDataUrl();
  return (
    <SmoothScroll>
      <main>
        <SealedHero qrDataUrl={qrDataUrl} />
      </main>
    </SmoothScroll>
  );
}
