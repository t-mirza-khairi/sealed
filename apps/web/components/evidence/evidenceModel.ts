import type {
  EvidenceAudience,
  EvidenceEvent,
  EvidenceSource,
  EvidenceVerification,
  FormattedEvidenceItem,
  VerificationBanner,
} from "./types";

export const EVIDENCE_COPY = {
  heading: "Paket Bukti",
  clientSubtitle:
    "Catatan kronologis kesepakatan proyek yang saling terhubung. Klik Verifikasi rantai untuk memastikan belum ada catatan yang berubah.",
  freelancerSubtitle:
    "Linimasa rantai hash SHA-256 per proyek untuk audit Kontrak, file unggahan, Paket Revisi, Addendum, dan pelunasan Tagihan QRIS.",
  verifyButton: "Verifikasi rantai",
  verifyingButton: "Memverifikasi...",
  printButton: "Unduh PDF",
  emptyTitle: "Belum ada peristiwa tercatat",
  emptyBody:
    "Rantai Paket Bukti dimulai otomatis saat Klien menyetujui Kontrak, lalu bertambah setiap unggahan file, Paket Revisi, Addendum, dan pelunasan Tagihan QRIS.",
  billingNote:
    "Catatan ini merekam kesepakatan proyek dan status pelunasan Tagihan QRIS per Milestone.",
} as const;

export const EVIDENCE_CATEGORY_LABELS: Record<string, string> = {
  graphic_design: "Desain grafis",
  illustration: "Ilustrasi",
  product_photo_editing: "Edit foto produk",
};

const WIB_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp${Math.abs(safe).toLocaleString("id-ID")}`;
}

export function formatWibDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${WIB_FORMATTER.format(d)} WIB`;
}

export function shortenHash(hash: string | null): string {
  if (!hash) return "Awal rantai";
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`;
}

export function buildEvidenceEndpoints(source: EvidenceSource): {
  listUrl: string;
  verifyUrl: string;
} {
  if (source.role === "freelancer") {
    return {
      listUrl: `/api/projects/${source.projectId}/evidence`,
      verifyUrl: `/api/projects/${source.projectId}/evidence/verify`,
    };
  }
  const encoded = encodeURIComponent(source.token);
  return {
    listUrl: `/api/p/${encoded}/evidence`,
    verifyUrl: `/api/p/${encoded}/evidence/verify`,
  };
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function asString(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function asNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function formatScopeLabel(label: string | null): string {
  if (label === "in_scope") return "Dalam scope";
  if (label === "out_of_scope") return "Di luar scope";
  return label ?? "-";
}

export function formatEvidenceEvent(
  ev: EvidenceEvent,
  audience: EvidenceAudience,
): FormattedEvidenceItem {
  const rec = asRecord(ev.payload);
  let categoryTag = "Peristiwa";
  let title = ev.kind;
  let summary = "Peristiwa proyek tercatat dalam rantai Paket Bukti.";
  const details: string[] = [];

  switch (ev.kind) {
    case "contract_approved": {
      categoryTag = "Kontrak";
      title = "Kontrak disetujui & terkunci";
      const clientName = asString(rec?.client_name);
      const contract = asRecord(rec?.contract);
      const price = asNumber(contract?.price);
      const quota = asNumber(contract?.revision_quota);
      summary = clientName
        ? `Disetujui oleh ${clientName} lewat link proyek.`
        : "Kontrak disetujui Klien dan mulai dikunci.";
      if (price !== null) details.push(`Nilai Kontrak ${formatRupiah(price)}`);
      if (quota !== null) details.push(`Kuota ${quota} Putaran`);
      break;
    }
    case "file_uploaded": {
      categoryTag = "File";
      title = "File hasil Milestone diunggah";
      const name = asString(rec?.name);
      const sha256 = asString(rec?.sha256);
      summary = name
        ? `File "${name}" diunggah dengan sidik jari digital.`
        : "File hasil Milestone diunggah oleh Freelancer.";
      if (sha256) {
        details.push(
          audience === "freelancer"
            ? `SHA-256 file: ${sha256}`
            : `Sidik jari file: ${shortenHash(sha256)}`,
        );
      }
      break;
    }
    case "revision_round_sent": {
      categoryTag = "Paket Revisi";
      title = "Paket Revisi dikirim Klien";
      const itemCount = asNumber(rec?.item_count);
      const usedQuota = rec?.used_quota;
      summary =
        itemCount !== null
          ? `${itemCount} catatan revisi dikirim untuk ditinjau Freelancer.`
          : "Klien mengirim Paket Revisi pada Milestone.";
      if (usedQuota === false) details.push("Di luar kuota Putaran gratis");
      break;
    }
    case "revision_labels_confirmed": {
      categoryTag = "Konfirmasi Scope";
      title = "Keputusan scope revisi dikonfirmasi Freelancer";
      const items = Array.isArray(rec?.items) ? rec.items : [];
      const extraPrice = asNumber(rec?.extra_round_price);
      const outOfScopeCount = items.filter(
        (it) => asString(asRecord(it)?.final_label) === "out_of_scope",
      ).length;
      summary =
        items.length > 0
          ? `${items.length} Permintaan dikonfirmasi (${outOfScopeCount} Di luar scope).`
          : "Freelancer mengonfirmasi label dan harga final revisi.";
      if (extraPrice !== null && extraPrice > 0) {
        details.push(`Biaya Putaran tambahan ${formatRupiah(extraPrice)}`);
      }
      if (audience === "freelancer") {
        for (const rawItem of items) {
          const item = asRecord(rawItem);
          if (!item) continue;
          const aiLabel = asString(item.ai_label);
          const finalLabel = asString(item.final_label);
          const finalPrice = asNumber(item.final_price);
          const priceText = finalPrice ? ` · ${formatRupiah(finalPrice)}` : "";
          details.push(
            `Saran AI: ${formatScopeLabel(aiLabel)} → Final: ${formatScopeLabel(finalLabel)}${priceText}`,
          );
        }
      }
      break;
    }
    case "addendum_responded": {
      categoryTag = "Addendum";
      title = "Keputusan Klien untuk Addendum tercatat";
      const totalAmount = asNumber(rec?.total_amount);
      const items = Array.isArray(rec?.items) ? rec.items : [];
      const approvedCount = items.filter(
        (it) => asString(asRecord(it)?.decision) === "approved",
      ).length;
      const rejectedCount = items.filter(
        (it) => asString(asRecord(it)?.decision) === "rejected",
      ).length;
      const extraDecision = asString(rec?.extra_round_decision);
      if (totalAmount !== null && totalAmount > 0) {
        summary = `Addendum disetujui sebesar ${formatRupiah(totalAmount)} dan Tagihan diterbitkan.`;
      } else {
        summary = "Klien merespons usulan Addendum biaya tambahan.";
      }
      if (approvedCount > 0) details.push(`${approvedCount} item disetujui`);
      if (rejectedCount > 0) details.push(`${rejectedCount} item ditolak`);
      if (extraDecision === "approved") details.push("Putaran tambahan disetujui");
      if (extraDecision === "rejected") details.push("Putaran tambahan ditolak");
      break;
    }
    case "invoice_paid": {
      categoryTag = "Pembayaran";
      title = "Tagihan lunas via QRIS";
      const amount = asNumber(rec?.amount);
      const orderId = asString(rec?.order_id);
      const invoiceIds = Array.isArray(rec?.invoice_ids) ? rec.invoice_ids : [];
      summary =
        amount !== null
          ? `Pembayaran QRIS sebesar ${formatRupiah(amount)} tercatat lunas.`
          : "Pembayaran Tagihan QRIS tercatat lunas.";
      if (invoiceIds.length > 0) details.push(`${invoiceIds.length} Tagihan lunas`);
      if (orderId && audience === "freelancer") details.push(`Order ${orderId}`);
      break;
    }
    default: {
      categoryTag = "Catatan";
      title = ev.kind;
      summary = "Peristiwa tercatat dalam rantai Paket Bukti.";
    }
  }

  return {
    id: ev.id,
    kind: ev.kind,
    categoryTag,
    title,
    summary,
    details,
    timeWib: formatWibDateTime(ev.created_at),
    createdAtUtc: ev.created_at,
    shortHash: shortenHash(ev.hash),
    shortPrevHash: shortenHash(ev.prev_hash),
    hash: ev.hash,
    prevHash: ev.prev_hash,
  };
}

export function summarizeVerification(
  result: EvidenceVerification | null,
  eventCount: number,
  audience: EvidenceAudience,
): VerificationBanner {
  if (!result) {
    return {
      tone: "idle",
      badge: "Belum dicek",
      title:
        audience === "client"
          ? "Siap dicek keasliannya di server"
          : "Rantai belum diverifikasi pada sesi ini",
      body:
        eventCount === 0
          ? "Belum ada peristiwa di proyek ini untuk diverifikasi."
          : audience === "client"
          ? `Tersedia ${eventCount} catatan saling terhubung. Tekan "Verifikasi rantai" untuk memeriksa apakah semua catatan masih utuh seperti aslinya.`
          : `Tersedia ${eventCount} peristiwa pada rantai proyek ini. Jalankan "Verifikasi rantai" untuk menghitung ulang SHA-256 di server.`,
    };
  }

  if (result.valid) {
    return {
      tone: "valid",
      badge: "Utuh & Terverifikasi",
      title:
        audience === "client"
          ? "Semua catatan asli dan belum pernah berubah"
          : "Rantai SHA-256 terverifikasi utuh di server",
      body:
        result.total_events === 0
          ? `Diverifikasi pada ${formatWibDateTime(result.verified_at)} (0 peristiwa tercatat).`
          : `Seluruh ${result.checked_events} dari ${result.total_events} peristiwa cocok dengan hash rantai pada ${formatWibDateTime(result.verified_at)}.`,
    };
  }

  const brokenText =
    result.broken_event_id !== null ? ` pada peristiwa #${result.broken_event_id}` : "";
  return {
    tone: "tampered",
    badge: "Terdeteksi Perubahan",
    title:
      audience === "client"
        ? "Ada catatan yang berubah dari aslinya"
        : "Ketidakcocokan hash terdeteksi pada rantai",
    body: `Verifikasi server berhenti di langkah ${result.checked_events} dari ${result.total_events}${brokenText} (${formatWibDateTime(result.verified_at)}). Data tidak lagi sesuai dengan catatan asli.`,
  };
}
