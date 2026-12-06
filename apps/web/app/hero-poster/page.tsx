import { notFound } from "next/navigation";
import { STEPS } from "@/components/sealed-hero/timeline";
import { generateDemoQrDataUrl } from "@/lib/hero-qr";
import HeroPosterCapture from "./HeroPosterCapture";

export const dynamic = "force-dynamic";

export default async function HeroPosterPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; variant?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();

  const { step: rawStep, variant: rawVariant } = await searchParams;
  const variant = rawVariant === "desktop" ? "desktop" : "mobile";
  const parsed = Number.parseInt(rawStep ?? "0", 10);
  const step = Number.isFinite(parsed) ? Math.max(0, Math.min(STEPS.length - 1, parsed)) : 0;
  const qrDataUrl = await generateDemoQrDataUrl();

  return <HeroPosterCapture step={step} variant={variant} qrDataUrl={qrDataUrl} />;
}
