"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { categoryLabel, filterCategories, type CategoryView } from "./categoryModel";

type ExtraOption = { value: string; label: string };

type CategoryComboboxProps = {
  id: string;
  categories: CategoryView[];
  value: string;
  onChange: (value: string) => void;
  /** Opsi tetap di atas daftar (mis. "Semua kategori"), selalu tampil saat mencari. */
  leading?: ExtraOption[];
  /** Bila diisi, baris aksi "Tambah Kategori" tampil di akhir daftar dengan teks yang sedang diketik. */
  onCreate?: (query: string) => void;
  placeholder?: string;
  className?: string;
  invalid?: boolean;
  describedBy?: string;
};

/** Pilihan Kategori yang bisa diketik untuk menyaring daftar dari GET /api/categories. */
export function CategoryCombobox({
  id,
  categories,
  value,
  onChange,
  leading = [],
  onCreate,
  placeholder = "Cari Kategori",
  className = "",
  invalid,
  describedBy,
}: CategoryComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = `${id}-list`;

  const options: ExtraOption[] = [
    ...leading,
    ...filterCategories(categories, query).map((c) => ({ value: c.slug, label: c.label })),
  ];
  const createIndex = onCreate ? options.length : -1;
  const itemCount = options.length + (onCreate ? 1 : 0);
  const typed = query.trim().replace(/\s+/g, " ");
  const selectedLabel =
    leading.find((o) => o.value === value)?.label ??
    (value ? categoryLabel(categories, value) : "");

  useEffect(() => {
    if (open) document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, id]);

  function openList() {
    setQuery("");
    setActive(Math.max(0, [...leading.map((o) => o.value), ...categories.map((c) => c.slug)].indexOf(value)));
    setOpen(true);
  }

  function pick(index: number) {
    setOpen(false);
    if (index === createIndex) onCreate?.(typed);
    else if (options[index]) onChange(options[index].value);
  }

  return (
    <div className="relative">
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && itemCount > 0 ? `${id}-opt-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        value={open ? query : selectedLabel}
        placeholder={open ? placeholder : categories.length === 0 ? "Memuat Kategori..." : placeholder}
        onFocus={openList}
        onClick={() => !open && openList()}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return openList();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((i) => (i + step + itemCount) % Math.max(itemCount, 1));
          } else if (e.key === "Enter" && open) {
            e.preventDefault(); // jangan kirim form saat memilih Kategori
            pick(active);
          } else if (e.key === "Escape" && open) {
            e.stopPropagation(); // tutup daftar dulu, bukan modal
            setOpen(false);
          }
        }}
        className={`${className} pr-9`}
      />
      <ChevronDown
        size={16}
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 translate-y-[-25%] text-[#6e6e73]"
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-60 w-full min-w-64 overflow-y-auto rounded-lg border border-[#d2d2d7] bg-white py-1 text-sm text-[#1d1d1f] shadow-lg"
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={o.value === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-2 ${i === active ? "bg-[#eefaf8]" : ""} ${
                o.value === value ? "font-semibold" : ""
              }`}
            >
              {o.label}
            </li>
          ))}
          {filterCategories(categories, query).length === 0 && typed && (
            <li className="px-3 py-2 text-xs text-[#6e6e73]">Kategori tidak ditemukan.</li>
          )}
          {onCreate && (
            <li
              id={`${id}-opt-${createIndex}`}
              role="option"
              aria-selected={false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(createIndex)}
              onMouseEnter={() => setActive(createIndex)}
              className={`mt-1 flex cursor-pointer gap-2 border-t border-[#e5e5ea] px-3 py-2.5 font-medium text-[#11786c] ${
                active === createIndex ? "bg-[#eefaf8]" : ""
              }`}
            >
              <Plus size={15} aria-hidden className="mt-0.5 shrink-0 self-start" />
              <span className="min-w-0 break-words">
                {typed ? `Tambah Kategori "${typed}"` : "Tambah Kategori baru"}
              </span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
