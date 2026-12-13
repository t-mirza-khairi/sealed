import { formatWibDateTime } from "./evidenceModel.ts";
import type {
  EvidencePackage,
  EvidenceVerification,
  FormattedEvidenceItem,
} from "./types.ts";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN_X = 48;
const TOP_Y = 790;
const BOTTOM_Y = 56;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

type PdfFont = "F1" | "F2" | "F3";

type PdfLine = {
  text: string;
  font: PdfFont;
  size: number;
  leading: number;
  spaceBefore?: number;
};

/** Normalisasi teks ke ASCII/Latin-1 aman agar PDF 1.4 standar terbaca konsisten di semua viewer. */
function sanitizePdfText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/\u00B7/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .trim();
}

function escapePdfLiteral(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [""];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let i = 0; i < word.length; i += maxChars) {
        lines.push(word.slice(i, i + maxChars));
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function maxCharsFor(font: PdfFont, size: number): number {
  const avgRatio = font === "F3" ? 0.6 : font === "F2" ? 0.52 : 0.49;
  return Math.max(24, Math.floor(CONTENT_WIDTH / (size * avgRatio)));
}

function buildDocumentLines(
  pkg: EvidencePackage,
  formatted: FormattedEvidenceItem[],
  verification: EvidenceVerification | null,
  categoryLabel: string,
): PdfLine[] {
  const lines: PdfLine[] = [];
  const pushWrapped = (
    text: string,
    font: PdfFont,
    size: number,
    leading: number,
    spaceBefore = 0,
  ) => {
    const wrapped = wrapText(text, maxCharsFor(font, size));
    wrapped.forEach((part, idx) => {
      lines.push({
        text: part,
        font,
        size,
        leading,
        spaceBefore: idx === 0 ? spaceBefore : 0,
      });
    });
  };

  pushWrapped(`Sealed - Paket Bukti: ${pkg.project_name}`, "F2", 16, 22);
  const metaParts = [
    `ID Proyek: #${pkg.project_id}`,
    categoryLabel ? `Kategori: ${categoryLabel}` : null,
    `Klien: ${pkg.client_name}`,
    `${formatted.length} peristiwa`,
  ].filter(Boolean);
  pushWrapped(metaParts.join(" | "), "F1", 10, 14, 4);

  const verifyStatus = verification
    ? verification.valid
      ? `UTUH (SERVER) - ${verification.checked_events}/${verification.total_events} peristiwa (${formatWibDateTime(verification.verified_at)})`
      : `TERDETEKSI PERUBAHAN pada peristiwa #${verification.broken_event_id ?? "-"} (${formatWibDateTime(verification.verified_at)})`
    : "BELUM DIVERIFIKASI PADA SESI INI";
  pushWrapped(`Status verifikasi: ${verifyStatus}`, "F2", 10, 15, 6);
  pushWrapped("--------------------------------------------------------------------------------", "F3", 9, 12, 6);

  if (formatted.length === 0) {
    pushWrapped("Belum ada peristiwa tercatat pada Paket Bukti proyek ini.", "F1", 10, 15, 8);
  } else {
    formatted.forEach((ev, index) => {
      const num = String(index + 1).padStart(2, "0");
      pushWrapped(
        `${num}. [${ev.categoryTag}] ${ev.title} (${ev.timeWib})`,
        "F2",
        11,
        15,
        10,
      );
      pushWrapped(ev.summary, "F1", 10, 14, 2);
      if (ev.details.length > 0) {
        pushWrapped(`Detail: ${ev.details.join(" | ")}`, "F1", 9, 13, 2);
      }
      pushWrapped(`SHA-256: ${ev.hash}`, "F3", 8, 11, 2);
      pushWrapped(`Prev:    ${ev.prevHash ?? "GENESIS (awal rantai)"}`, "F3", 8, 11, 0);
    });
  }

  pushWrapped("--------------------------------------------------------------------------------", "F3", 9, 12, 10);
  pushWrapped(
    "Catatan: Rantai SHA-256 mencatat kesepakatan proyek, unggahan file, Paket Revisi, Addendum, dan pelunasan Tagihan QRIS.",
    "F1",
    9,
    13,
    4,
  );
  return lines;
}

function paginateLines(lines: PdfLine[]): string[] {
  const pages: string[][] = [[]];
  let y = TOP_Y;

  for (const line of lines) {
    const gap = line.spaceBefore ?? 0;
    if (y - gap - line.leading < BOTTOM_Y && pages[pages.length - 1].length > 0) {
      pages.push([]);
      y = TOP_Y;
    } else {
      y -= gap;
    }
    const cmd = `BT /${line.font} ${line.size} Tf 1 0 0 1 ${MARGIN_X} ${y} Tm (${escapePdfLiteral(line.text)}) Tj ET`;
    pages[pages.length - 1].push(cmd);
    y -= line.leading;
  }

  return pages.map((cmds, idx) => {
    const footer = `BT /F1 8 Tf 1 0 0 1 ${MARGIN_X} 28 Tm (Halaman ${idx + 1} dari ${pages.length} - Sealed Paket Bukti) Tj ET`;
    return [...cmds, footer].join("\n");
  });
}

export function buildEvidencePdfBytes(
  pkg: EvidencePackage,
  formatted: FormattedEvidenceItem[],
  verification: EvidenceVerification | null,
  categoryLabel: string,
): Uint8Array {
  const lines = buildDocumentLines(pkg, formatted, verification, categoryLabel);
  const pageStreams = paginateLines(lines);

  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj("");
  const pagesId = addObj("");
  const fontRegularId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontBoldId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const fontMonoId = addObj("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>");

  const pageIds: number[] = [];
  for (const stream of pageStreams) {
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R /F3 ${fontMonoId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((body, idx) => {
    offsets.push(out.length);
    out += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefOffset = out.length;
  out += `xref\n0 ${objects.length + 1}\n`;
  out += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new TextEncoder().encode(out);
}
