import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Clock, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ClientProjectShell } from "@/components/client-billing/ClientProjectShell";
import { extractApiErrorMessage } from "@/components/client-billing/billingModel";
import type { ClientProjectView } from "@/components/client-billing/types";
import type { CurrentUser } from "@/components/dashboard/types";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

type FetchResult =
  | { kind: "ok"; project: ClientProjectView }
  | { kind: "not_found" }
  | { kind: "draft"; message: string }
  | { kind: "error"; message: string };

async function fetchClientProject(token: string): Promise<FetchResult> {
  try {
    const res = await fetch(`${API}/api/p/${encodeURIComponent(token)}`, {
      cache: "no-store",
    });
    if (res.status === 404) return { kind: "not_found" };
    const body = await res.json().catch(() => null);
    if (res.status === 409) {
      return {
        kind: "draft",
        message: extractApiErrorMessage(body, "Kontrak sedang disiapkan Freelancer."),
      };
    }
    if (!res.ok || !body) {
      return {
        kind: "error",
        message: extractApiErrorMessage(body, "Data proyek belum dapat dimuat."),
      };
    }
    return { kind: "ok", project: body as ClientProjectView };
  } catch {
    return { kind: "error", message: "Tidak dapat terhubung ke server API." };
  }
}

// Akses tetap lewat token (ADR-0004); sesi hanya mengubah label "Tanpa Login".
async function fetchClientSession(): Promise<CurrentUser | null> {
  const cookie = (await cookies()).toString();
  if (!cookie) return null;
  const res = await fetch(`${API}/api/auth/me`, { cache: "no-store", headers: { cookie } }).catch(
    () => null,
  );
  if (!res?.ok) return null;
  const user = (await res.json().catch(() => null)) as CurrentUser | null;
  return user?.role === "client" ? user : null;
}

export default async function ClientProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { token } = await params;
  const { tab } = await searchParams;

  const [result, sessionUser] = await Promise.all([
    fetchClientProject(token),
    fetchClientSession(),
  ]);

  if (result.kind === "not_found") {
    notFound();
  }

  if (result.kind === "draft") {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#f5f5f7] px-4 py-12 text-[#1d1d1f] [color-scheme:light]">
        <section className="w-full max-w-md space-y-4 rounded-2xl border border-[#e5e5ea] bg-white p-8 text-center">
          <div className="flex justify-center">
            <Logo className="text-xl text-[#1d1d1f]" />
          </div>
          <div className="mx-auto inline-flex size-11 items-center justify-center rounded-full border border-[#4ad0be] bg-[#eefaf8] text-[#11786c]">
            <Clock size={20} aria-hidden />
          </div>
          <h1 className="text-xl font-semibold text-[#1d1d1f]">{result.message}</h1>
          <p className="text-sm leading-relaxed text-[#6e6e73]">
            Tautan proyek ini terbuka tanpa login. Muat ulang halaman setelah Freelancer mengirim Kontrak.
          </p>
        </section>
      </main>
    );
  }

  if (result.kind === "error") {
    return (
      <main className="flex min-h-svh items-center justify-center bg-[#f5f5f7] px-4 py-12 text-[#1d1d1f] [color-scheme:light]">
        <section
          role="alert"
          className="w-full max-w-md space-y-4 rounded-2xl border border-[#b91c1c] bg-white p-8 text-center"
        >
          <div className="flex justify-center">
            <Logo className="text-xl text-[#1d1d1f]" />
          </div>
          <h1 className="text-lg font-semibold text-[#b91c1c]">{result.message}</h1>
          <a
            href={`/p/${encodeURIComponent(token)}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-sm font-medium text-[#f5f5f7] transition-colors motion-reduce:transition-none hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
          >
            <RefreshCw size={15} aria-hidden />
            Muat ulang halaman
          </a>
        </section>
      </main>
    );
  }

  return (
    <ClientProjectShell
      token={token}
      initialProject={result.project}
      initialTab={tab}
      sessionUser={sessionUser}
    />
  );
}
