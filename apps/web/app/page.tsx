import QRCode from "qrcode";
import SealedHero from "@/components/sealed-hero/SealedHero";
import SmoothScroll from "@/lib/smooth-scroll";

export default async function Home() {
  // QR sungguhan dibuat di server: library qrcode tidak ikut ke bundle klien.
  const qrSvg = await QRCode.toString("SEALED-DEMO-INV-0001", {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#1c1917", light: "#ffffff" },
  });
  return (
    <SmoothScroll>
      <main>
        <SealedHero qrSvg={qrSvg} />
      </main>
    </SmoothScroll>
  );
}
