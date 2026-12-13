import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import { Logo } from "@/components/Logo";
import { getInitials } from "@/components/dashboard/dashboardModel";
import { PortfolioGallery } from "@/components/profile/PortfolioGallery";
import type { FreelancerProfile } from "@/components/profile/profileModel";
import { categoryLabel, type CategoryView } from "@/components/category/categoryModel";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

/** Profil Freelancer yang dibuka Klien dari Penawaran. */
export default async function FreelancerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const freelancerId = Number(id);
  if (!Number.isSafeInteger(freelancerId) || freelancerId <= 0) notFound();

  const cookie = (await cookies()).toString();
  const res = await fetch(`${API}/api/freelancers/${freelancerId}`, {
    cache: "no-store",
    headers: { cookie },
  }).catch(() => null);
  if (res?.status === 401) redirect("/login");
  if (res?.status === 404) notFound();
  if (!res?.ok) throw new Error("Profil Freelancer belum dapat dimuat.");
  const profile = (await res.json()) as FreelancerProfile;
  const categories: CategoryView[] = await fetch(`${API}/api/categories`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);

  return (
    <main className="min-h-svh bg-[#f5f5f7] px-4 py-8 text-[#1d1d1f] [color-scheme:light]">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex items-center justify-between">
          <Logo className="text-xl text-[#1d1d1f]" />
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#d2d2d7] bg-white px-3 text-xs font-medium hover:bg-[#f5f5f7]"
          >
            <ArrowLeft size={14} aria-hidden />
            Dashboard
          </Link>
        </div>
        <section className="rounded-2xl border border-[#e5e5ea] bg-white p-6">
          <div className="flex items-center gap-4">
            <div
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#158477] text-sm font-semibold text-white"
              aria-hidden
            >
              {getInitials(profile.full_name)}
            </div>
            <div>
              <h1 className="text-lg font-semibold">{profile.full_name}</h1>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-[#6e6e73]">
                {profile.category ? categoryLabel(categories, profile.category) : "Kategori belum diisi"}
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} aria-hidden />
                  {profile.city ?? "Kota belum diisi"}
                </span>
              </p>
            </div>
          </div>
        </section>
        <section className="space-y-4 rounded-2xl border border-[#e5e5ea] bg-white p-6" aria-labelledby="portfolio-title">
          <h2 id="portfolio-title" className="text-base font-semibold">
            Portofolio
          </h2>
          <PortfolioGallery items={profile.portfolio} />
        </section>
      </div>
    </main>
  );
}
