"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import {
  EVIDENCE_COPY,
  buildEvidenceEndpoints,
  formatEvidenceEvent,
  formatWibDateTime,
  summarizeVerification,
} from "./evidenceModel";
import { buildEvidencePdfBytes } from "./evidencePdf";
import type {
  EvidenceAudience,
  EvidencePackage,
  EvidenceSource,
  EvidenceVerification,
} from "./types";
import { categoryLabel as labelOf } from "../category/categoryModel";
import { useCategories } from "../category/useCategories";

type EvidenceWorkspaceProps = {
  source: EvidenceSource;
  audience: EvidenceAudience;
  initialPackage?: EvidencePackage | null;
};

function extractErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "message" in body) {
    const msg = (body as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  }
  return fallback;
}

export function EvidenceWorkspace({
  source,
  audience,
  initialPackage = null,
}: EvidenceWorkspaceProps) {
  const [categories] = useCategories();
  const { listUrl, verifyUrl } = buildEvidenceEndpoints(source);

  const [pkg, setPkg] = useState<EvidencePackage | null>(initialPackage);
  const [loading, setLoading] = useState<boolean>(initialPackage === null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verification, setVerification] = useState<EvidenceVerification | null>(null);

  const [selectedEventId, setSelectedEventId] = useState<number | null>(
    initialPackage?.events[0]?.id ?? null,
  );
  const [copiedHashId, setCopiedHashId] = useState<number | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const fetchPackage = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(listUrl, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) {
        setLoadError(extractErrorMessage(body, "Paket Bukti belum dapat dimuat."));
        return;
      }
      const data = body as EvidencePackage;
      setPkg(data);
      setSelectedEventId((cur) => cur ?? data.events[0]?.id ?? null);
    } catch {
      setLoadError("Tidak dapat terhubung ke server API.");
    } finally {
      setLoading(false);
    }
  }, [listUrl]);

  useEffect(() => {
    if (initialPackage !== null) return;
    void fetchPackage();
  }, [fetchPackage, initialPackage]);

  async function handleVerify() {
    if (verifying) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await fetch(verifyUrl, { method: "POST", cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) {
        setVerifyError(extractErrorMessage(body, "Verifikasi rantai gagal. Coba lagi."));
        return;
      }
      const result = body as EvidenceVerification;
      setVerification(result);
      if (!result.valid && result.broken_event_id !== null) {
        setSelectedEventId(result.broken_event_id);
      }
    } catch {
      setVerifyError("Tidak dapat terhubung ke server untuk verifikasi.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleCopyHash(eventId: number, hash: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(hash);
      } catch {
        // Abaikan bila clipboard ditolak browser
      }
    }
    setCopiedHashId(eventId);
    window.setTimeout(() => {
      setCopiedHashId((cur) => (cur === eventId ? null : cur));
    }, 1800);
  }

  function handleDownloadPdf() {
    if (!pkg || typeof window === "undefined") return;
    const categoryText = labelOf(categories, pkg.category);
    const bytes = buildEvidencePdfBytes(pkg, formatted, verification, categoryText);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: "application/pdf" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `paket-bukti-proyek-${pkg.project_id}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    setPdfNotice("PDF Paket Bukti berhasil diunduh.");
    window.setTimeout(() => setPdfNotice(null), 4000);
  }

  if (loading && !pkg) {
    return (
      <section
        aria-busy="true"
        className="space-y-4 rounded-2xl border border-[#e5e5ea] bg-white p-6"
      >
        <div className="h-8 w-48 animate-pulse rounded-lg bg-[#f0f0f3] motion-reduce:animate-none" />
        <div className="h-20 animate-pulse rounded-xl bg-[#f5f5f7] motion-reduce:animate-none" />
        <div className="h-28 animate-pulse rounded-xl bg-[#f5f5f7] motion-reduce:animate-none" />
      </section>
    );
  }

  if (loadError && !pkg) {
    return (
      <section
        role="alert"
        className="space-y-4 rounded-2xl border border-[#b91c1c]/40 bg-white p-6"
      >
        <p className="text-sm font-semibold text-[#b91c1c]">{loadError}</p>
        <button
          type="button"
          onClick={() => void fetchPackage()}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#1d1d1f] px-4 text-xs font-medium text-[#f5f5f7] hover:bg-[#48484d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
        >
          <RefreshCw size={14} aria-hidden />
          Muat ulang Paket Bukti
        </button>
      </section>
    );
  }

  const events = pkg?.events ?? [];
  const formatted = events.map((ev) => formatEvidenceEvent(ev, audience));
  const banner = summarizeVerification(verification, events.length, audience);
  const selectedRaw = events.find((e) => e.id === selectedEventId) ?? events[0] ?? null;

  const primaryVerifyClass =
    audience === "client"
      ? "bg-[#0051a8] text-white hover:bg-[#003e82] focus-visible:outline-[#0051a8]"
      : "bg-[#158477] text-white hover:bg-[#11786c] focus-visible:outline-[#158477]";

  const categoryLabel = pkg
    ? labelOf(categories, pkg.category)
    : "";

  return (
    <section className="evidence-print-root overflow-hidden rounded-2xl border border-[#e5e5ea] bg-white print:rounded-none print:border-0">
      {/* Masthead khusus cetak PDF A4 */}
      <div className="hidden border-b border-[#1d1d1f] pb-4 print:block">
        <div className="flex items-start justify-between gap-4">
          <div>
            <Logo className="text-lg text-[#1d1d1f]" />
            <h1 className="mt-2 text-xl font-bold text-[#1d1d1f]">
              Paket Bukti — {pkg?.project_name ?? "Proyek Sealed"}
            </h1>
            <p className="mt-0.5 text-xs text-[#48484d]">
              {categoryLabel ? `${categoryLabel} · ` : ""}Klien: {pkg?.client_name ?? "-"} ·{" "}
              {events.length} peristiwa tercatat
            </p>
          </div>
          <div className="text-right font-mono text-xs text-[#48484d]">
            <p>ID Proyek: #{pkg?.project_id ?? "-"}</p>
            <p>
              Status verifikasi:{" "}
              {verification
                ? verification.valid
                  ? "UTUH (SERVER)"
                  : `TERDETEKSI PERUBAHAN (#${verification.broken_event_id ?? "-"})`
                : "BELUM DIVERIFIKASI"}
            </p>
            {verification && <p>{formatWibDateTime(verification.verified_at)}</p>}
          </div>
        </div>
      </div>

      {/* Header layar */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e5e5ea] bg-stage-evidence-tint px-6 py-5 print:hidden">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-stage-evidence-accent bg-white px-2 py-0.5 font-mono text-[11px] font-semibold tracking-[0.04em] text-[#1d1d1f] uppercase">
              <FolderOpen size={12} aria-hidden />
              {EVIDENCE_COPY.heading}
            </span>
            <span className="font-mono text-xs font-medium tabular-nums text-[#48484d]">
              {events.length} peristiwa
            </span>
          </div>

          <h1 className="mt-2 text-xl font-semibold tracking-tight text-[#1d1d1f] sm:text-2xl">
            {pkg ? `Paket Bukti · ${pkg.project_name}` : EVIDENCE_COPY.heading}
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#48484d]">
            {audience === "client"
              ? EVIDENCE_COPY.clientSubtitle
              : EVIDENCE_COPY.freelancerSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={verifying}
            onClick={() => void handleVerify()}
            className={`inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] px-4 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${primaryVerifyClass}`}
          >
            <ShieldCheck size={15} aria-hidden />
            {verifying ? EVIDENCE_COPY.verifyingButton : EVIDENCE_COPY.verifyButton}
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#d2d2d7] bg-white px-4 text-xs font-semibold text-[#1d1d1f] transition-colors motion-reduce:transition-none hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1d1f]"
          >
            <FileDown size={15} aria-hidden />
            {EVIDENCE_COPY.printButton}
          </button>
        </div>
      </div>

      <div className="space-y-5 p-6 print:px-0 print:py-4">
        {/* Banner Status Verifikasi Server */}
        <div
          role={banner.tone === "tampered" ? "alert" : "status"}
          aria-live="polite"
          className={`flex flex-wrap items-start justify-between gap-3 rounded-lg px-4 py-3.5 print:rounded-none ${
            banner.tone === "valid"
              ? "bg-[#eef6e7] text-[#27500a]"
              : banner.tone === "tampered"
              ? "bg-[#fef2f2] text-[#991b1b]"
              : "bg-[#f5f5f7] text-[#1d1d1f]"
          }`}
        >
          <div className="flex min-w-0 items-start gap-3">
            {banner.tone === "valid" ? (
              <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#27500a]" aria-hidden />
            ) : banner.tone === "tampered" ? (
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#b91c1c]" aria-hidden />
            ) : (
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#6e6e73]" aria-hidden />
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold">{banner.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed opacity-90">{banner.body}</p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
              banner.tone === "valid"
                ? "border-[#3b6d11]/40 bg-white text-[#27500a]"
                : banner.tone === "tampered"
                ? "border-[#b91c1c]/40 bg-white text-[#991b1b]"
                : "border-[#d2d2d7] bg-white text-[#48484d]"
            }`}
          >
            {banner.badge}
          </span>
        </div>

        {verifyError && (
          <p
            role="alert"
            className="rounded-xl border border-[#b91c1c]/40 bg-[#fef2f2] px-4 py-2.5 text-xs font-medium text-[#b91c1c]"
          >
            {verifyError}
          </p>
        )}

        {pdfNotice && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-xl border border-verified-green-border/30 bg-verified-green-bg px-4 py-2.5 text-xs font-medium text-verified-green-text print:hidden"
          >
            {pdfNotice}
          </p>
        )}

        {/* Linimasa + Inspektur (Freelancer desktop) */}
        {formatted.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-[#1d1d1f]">{EVIDENCE_COPY.emptyTitle}</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#6e6e73]">
              {EVIDENCE_COPY.emptyBody}
            </p>
          </div>
        ) : (
          <div
            className={
              audience === "freelancer"
                ? "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px] print:block"
                : ""
            }
          >
            <ol className="space-y-3">
              {formatted.map((ev, index) => {
                const isBroken =
                  verification !== null &&
                  !verification.valid &&
                  verification.broken_event_id === ev.id;
                const isSelected = audience === "freelancer" && selectedRaw?.id === ev.id;

                return (
                  <li
                    key={ev.id}
                    className={`evidence-print-item rounded-xl border p-4 transition-colors ${
                      isBroken
                        ? "border-[#b91c1c] bg-[#fef2f2]/60"
                        : isSelected
                        ? "border-[#158477] bg-[#f7fcfb]"
                        : "border-[#e5e5ea] bg-white"
                    } print:border-[#d2d2d7] print:bg-white`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="inline-flex rounded-[4px] border border-[#d2d2d7] bg-[#f5f5f7] px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#3a3a3f]">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="rounded-[4px] border border-[#e5e5ea] bg-[#fbfbfd] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#48484d]">
                          {ev.categoryTag}
                        </span>
                        {isBroken && (
                          <span className="rounded-[4px] border border-[#b91c1c] bg-[#fef2f2] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#991b1b]">
                            Hash tidak cocok
                          </span>
                        )}
                      </div>
                      <time
                        dateTime={ev.createdAtUtc}
                        className="font-mono text-xs tabular-nums text-[#6e6e73]"
                      >
                        {ev.timeWib}
                      </time>
                    </div>

                    <h2 className="mt-2 text-sm font-semibold text-[#1d1d1f]">{ev.title}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-[#48484d]">{ev.summary}</p>

                    {ev.details.length > 0 && (
                      <ul className="mt-2.5 flex flex-wrap gap-1.5">
                        {ev.details.map((detail, i) => (
                          <li
                            key={i}
                            className="rounded-[6px] border border-[#ececf0] bg-[#fbfbfd] px-2.5 py-1 text-xs text-[#3a3a3f]"
                          >
                            {detail}
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Sidik jari SHA-256 (ringkas di layar, penuh 64-hex saat cetak PDF) */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#f0f0f3] pt-2.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-[#6e6e73]">
                        <span className="print:hidden">
                          Hash:{" "}
                          <span className="font-medium text-[#1d1d1f]">{ev.shortHash}</span>
                        </span>
                        <span className="print:hidden">
                          Sebelumnya: <span>{ev.shortPrevHash}</span>
                        </span>
                        <div className="hidden space-y-0.5 break-all text-xs text-[#1d1d1f] print:block">
                          <p>SHA-256: {ev.hash}</p>
                          <p>Prev: {ev.prevHash ?? "GENESIS (awal rantai)"}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 print:hidden">
                        <button
                          type="button"
                          onClick={() => void handleCopyHash(ev.id, ev.hash)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-[#e5e5ea] bg-white px-2.5 text-[11px] font-medium text-[#48484d] hover:bg-[#f5f5f7] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#1d1d1f]"
                        >
                          {copiedHashId === ev.id ? (
                            <>
                              <Check size={12} className="text-[#3b6d11]" aria-hidden />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy size={12} aria-hidden />
                              Salin hash
                            </>
                          )}
                        </button>

                        {audience === "freelancer" && (
                          <button
                            type="button"
                            onClick={() => setSelectedEventId(ev.id)}
                            className="inline-flex h-8 cursor-pointer items-center rounded-md border border-[#e5e5ea] bg-[#fbfbfd] px-2.5 text-[11px] font-medium text-[#1d1d1f] hover:bg-[#f0f0f3] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#158477]"
                          >
                            {isSelected ? "Sedang dilihat" : "Inspeksi"}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>

            {/* Panel Inspektur Peristiwa khusus Freelancer (tersembunyi saat cetak PDF) */}
            {audience === "freelancer" && selectedRaw && (
              <aside className="rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-4 print:hidden">
                <div className="flex items-baseline justify-between gap-2 border-b border-[#e5e5ea] pb-2.5">
                  <h2 className="text-xs font-semibold text-[#1d1d1f]">Inspektur Peristiwa</h2>
                  <span className="font-mono text-[11px] font-semibold text-[#6e6e73]">
                    #{selectedRaw.id}
                  </span>
                </div>

                <dl className="mt-3 space-y-3 text-xs">
                  <div>
                    <dt className="font-mono text-[11px] font-semibold tracking-[0.05em] text-[#6e6e73] uppercase">
                      Jenis
                    </dt>
                    <dd className="mt-0.5 font-mono text-[11.5px] font-medium text-[#1d1d1f]">
                      {selectedRaw.kind}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] font-semibold tracking-[0.05em] text-[#6e6e73] uppercase">
                      Waktu (UTC)
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs tabular-nums text-[#1d1d1f]">
                      {selectedRaw.created_at}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] font-semibold tracking-[0.05em] text-[#6e6e73] uppercase">
                      SHA-256 Hash
                    </dt>
                    <dd className="mt-0.5 break-all rounded-lg border border-[#e5e5ea] bg-white p-2 font-mono text-xs leading-relaxed text-[#1d1d1f]">
                      {selectedRaw.hash}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] font-semibold tracking-[0.05em] text-[#6e6e73] uppercase">
                      Hash Sebelumnya
                    </dt>
                    <dd className="mt-0.5 break-all rounded-lg border border-[#e5e5ea] bg-white p-2 font-mono text-xs leading-relaxed text-[#48484d]">
                      {selectedRaw.prev_hash ?? "null (peristiwa pertama)"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] font-semibold tracking-[0.05em] text-[#6e6e73] uppercase">
                      Payload Tercatat
                    </dt>
                    <dd className="mt-1 max-h-56 overflow-auto rounded-lg border border-[#e5e5ea] bg-white p-2.5 font-mono text-xs leading-relaxed whitespace-pre-wrap text-[#1d1d1f]">
                      {typeof selectedRaw.payload === "string"
                        ? selectedRaw.payload
                        : JSON.stringify(selectedRaw.payload, null, 2)}
                    </dd>
                  </div>
                </dl>
              </aside>
            )}
          </div>
        )}

        {/* Catatan kaki non-escrow */}
        <p className="border-t border-[#f0f0f3] pt-3 text-xs leading-relaxed text-[#6e6e73]">
          {EVIDENCE_COPY.billingNote}
        </p>
      </div>
    </section>
  );
}
