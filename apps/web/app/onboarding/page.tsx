import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { CurrentUser } from "@/components/dashboard/types";
import { RoleChooser } from "./RoleChooser";

export const metadata: Metadata = {
  title: "Pilih Peran — Sealed",
};

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

export default async function OnboardingPage() {
  const cookie = (await cookies()).toString();
  // Bila API gagal dijangkau, tetap tampilkan pilihan; galatnya muncul saat memilih.
  const res = await fetch(`${API}/api/auth/me`, { cache: "no-store", headers: { cookie } }).catch(
    () => null,
  );
  if (res?.status === 401) redirect("/login");
  const user = res?.ok ? ((await res.json().catch(() => null)) as CurrentUser | null) : null;
  if (user?.role) redirect("/dashboard");

  return <RoleChooser />;
}
