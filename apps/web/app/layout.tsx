import type { Metadata } from "next";
import { DemoRoleToggle } from "@/components/demo/DemoRoleToggle";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sealed",
  description: "Menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        {children}
        <DemoRoleToggle />
      </body>
    </html>
  );
}
