import { ExternalLink, Trash2 } from "lucide-react";
import type { PortfolioItem } from "./profileModel";

/** Gambar dan link portofolio; tombol hapus hanya muncul bila `onDelete` diberikan (pemilik profil). */
export function PortfolioGallery({
  items,
  onDelete,
  busyId,
}: {
  items: PortfolioItem[];
  onDelete?: (id: number) => void;
  busyId?: number | null;
}) {
  if (items.length === 0) {
    return <p className="text-xs text-[#6e6e73]">Belum ada portofolio.</p>;
  }
  const images = items.filter((i) => i.kind === "image");
  const links = items.filter((i) => i.kind === "link");
  const removeButton = (item: PortfolioItem, label: string) =>
    onDelete && (
      <button
        type="button"
        onClick={() => onDelete(item.id)}
        disabled={busyId === item.id}
        aria-label={label}
        className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#e5e5ea] bg-white text-[#b91c1c] hover:bg-[#fef2f2] disabled:opacity-50"
      >
        <Trash2 size={15} aria-hidden />
      </button>
    );

  return (
    <div className="space-y-4">
      {images.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((item, i) => (
            <li key={item.id} className="relative overflow-hidden rounded-xl border border-[#e5e5ea] bg-[#fbfbfd]">
              <img src={item.url} alt={`Portofolio ${i + 1}`} className="h-44 w-full object-cover" />
              {onDelete && <div className="absolute right-2 top-2">{removeButton(item, `Hapus gambar portofolio ${i + 1}`)}</div>}
            </li>
          ))}
        </ul>
      )}
      {links.length > 0 && (
        <ul className="space-y-2">
          {links.map((item) => (
            <li key={item.id} className="flex items-center gap-2 rounded-xl border border-[#e5e5ea] bg-[#fbfbfd] p-3 text-xs">
              <ExternalLink size={14} className="shrink-0 text-[#11786c]" aria-hidden />
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="min-w-0 flex-1 truncate font-medium text-[#1d1d1f] underline-offset-2 hover:underline"
              >
                {item.url}
              </a>
              {removeButton(item, `Hapus link ${item.url}`)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
