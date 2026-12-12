"use client";

import { useEffect, useState } from "react";
import { fetchCategories, type CategoryView } from "./categoryModel";

/** Daftar Kategori aktif dari GET /api/categories; kosong sampai termuat. */
export function useCategories() {
  const [categories, setCategories] = useState<CategoryView[]>([]);
  useEffect(() => {
    let alive = true;
    void fetchCategories().then((list) => alive && setCategories(list));
    return () => {
      alive = false;
    };
  }, []);
  return [categories, setCategories] as const;
}
