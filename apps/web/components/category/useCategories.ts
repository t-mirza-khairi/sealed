"use client";

import { useEffect, useSyncExternalStore } from "react";
import { fetchCategories, type CategoryView } from "./categoryModel";

// Satu daftar untuk semua komponen di halaman: Kategori yang dibuat di form Brief langsung muncul di filter Papan.
let categories: CategoryView[] = [];
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish(next: CategoryView[]) {
  categories = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const EMPTY: CategoryView[] = [];

/** Kategori aktif dari GET /api/categories (kosong sampai termuat) dan cara menambah Kategori baru ke daftar. */
export function useCategories() {
  const list = useSyncExternalStore(subscribe, () => categories, () => EMPTY);
  useEffect(() => {
    if (categories.length > 0 || loading) return;
    loading = fetchCategories().then((next) => {
      loading = null; // gagal (daftar kosong) dicoba lagi saat komponen berikutnya dipasang
      if (next.length > 0) publish(next);
    });
  }, []);
  return [list, addCategory] as const;
}

function addCategory(category: CategoryView) {
  if (!categories.some((c) => c.slug === category.slug)) publish([...categories, category]);
}
