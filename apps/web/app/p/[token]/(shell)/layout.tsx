import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Clock, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ClientProjectShell } from "@/components/client-billing/ClientProjectShell";
import { fetchClientProject, fetchClientSession } from "./clientProjectServer";

export const dynamic = "force-dynamic";

export default async function ClientProjectLayout({
  params,
  children,
}: {
  params: Promise<{ token: string }>;
  children: ReactNode;
}) {
  const { token } = await params;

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
    <ClientProjectShell token={token} initialProject={result.project} sessionUser={sessionUser}>
      {children}
    </ClientProjectShell>
  );
}
