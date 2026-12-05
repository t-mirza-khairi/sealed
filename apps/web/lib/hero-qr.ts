import QRCode from "qrcode";
import { DEMO_QR_PAYLOAD } from "../components/sealed-hero/three/stageCopy.ts";

/** Buat texture QR demo di server sebagai data URL PNG agar library qrcode tidak ikut ke bundle klien. */
export async function generateDemoQrDataUrl(): Promise<string> {
  return QRCode.toDataURL(DEMO_QR_PAYLOAD, {
    margin: 1,
    errorCorrectionLevel: "M",
    width: 256,
    color: { dark: "#1c1917", light: "#ffffff" },
  });
}
