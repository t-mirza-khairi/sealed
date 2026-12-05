import Link from "next/link";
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
        <section className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-start justify-center gap-4 p-8">
          <h2 className="text-2xl font-semibold">Mulai proyek pertamamu</h2>
          <p className="text-stone-600">
            Sealed menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas.
          </p>
          <p className="flex gap-3">
            <Link href="/register" className="rounded-lg bg-stone-900 px-4 py-2 text-white">Daftar</Link>
            <Link href="/login" className="rounded-lg border border-stone-300 px-4 py-2">Masuk</Link>
          </p>
        </section>
      </main>
    </SmoothScroll>
  );
}
