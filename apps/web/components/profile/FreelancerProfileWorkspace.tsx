"use client";

import { Info } from "lucide-react";
import { getInitials } from "@/components/dashboard/dashboardModel";
import type { CurrentUser } from "@/components/dashboard/types";
import { FreelancerProfileEditor } from "./FreelancerProfileEditor";
import type { FreelancerProfile } from "./profileModel";

type FreelancerProfileWorkspaceProps = {
  user: CurrentUser;
  initialProfile: FreelancerProfile | null;
  profileEditAvailable: boolean;
};

/**
 * Workspace tab Profil Freelancer: ringkasan akun terdaftar sekaligus editor kota, Kategori, dan portofolio.
 */
export function FreelancerProfileWorkspace({
  user,
  initialProfile,
  profileEditAvailable,
}: FreelancerProfileWorkspaceProps) {
  const displayName = user.full_name?.trim() || user.email;
  const canEdit = profileEditAvailable && initialProfile !== null;

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[#e5e5ea] bg-white p-6">
        <div className="flex flex-wrap items-center gap-4 border-b border-[#f0f0f3] pb-5">
          <div
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#158477] text-sm font-semibold text-white"
            aria-hidden
          >
            {getInitials(displayName)}
          </div>
          <div>
            <h2 className="text-base font-semibold text-[#1d1d1f]">{displayName}</h2>
            <p className="text-xs text-[#6e6e73]">Akun Freelancer terdaftar</p>
          </div>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4">
            <dt className="text-xs font-medium text-[#6e6e73]">Nama lengkap</dt>
            <dd className="mt-1 text-sm font-semibold text-[#1d1d1f]">
              {user.full_name?.trim() || "Belum diisi"}
            </dd>
          </div>
          <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4">
            <dt className="text-xs font-medium text-[#6e6e73]">Email</dt>
            <dd className="mt-1 text-sm font-semibold text-[#1d1d1f]">{user.email}</dd>
          </div>
          <div className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4">
            <dt className="text-xs font-medium text-[#6e6e73]">Nomor telepon</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-[#1d1d1f]">
              {user.phone?.trim() || "Belum diisi"}
            </dd>
          </div>
        </dl>

        {!canEdit && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#e5e5ea] bg-[#f5f5f7] p-4 text-xs text-[#48484d]">
            <Info size={16} className="mt-0.5 shrink-0 text-[#11786c]" aria-hidden />
            <p className="leading-relaxed">
              Profil Freelancer belum dapat dimuat dari server API. Muat ulang halaman untuk
              menyunting kota, Kategori, dan portofolio.
            </p>
          </div>
        )}
      </div>

      {canEdit && <FreelancerProfileEditor initialProfile={initialProfile} />}
    </section>
  );
}
