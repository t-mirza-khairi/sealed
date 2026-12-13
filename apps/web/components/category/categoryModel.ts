// Kontrak GET/POST /api/categories (docs/api.md, "Kategori").
export type CategoryView = { slug: string; label: string };

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/** Slug yang tidak ada di daftar aktif (Kategori nonaktif pada data lama) tampil apa adanya. */
export function categoryLabel(categories: CategoryView[], slug: string): string {
  return categories.find((c) => c.slug === slug)?.label ?? slug;
}

const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

/** Saring Kategori menurut label; kueri kosong memberi seluruh daftar. */
export function filterCategories(categories: CategoryView[], query: string): CategoryView[] {
  const q = normalize(query);
  return q ? categories.filter((c) => normalize(c.label).includes(q)) : categories;
}

/** Kategori aktif; daftar kosong saat gagal agar halaman tetap jalan dengan slug. */
export async function fetchCategories(fetchFn: FetchLike = fetch): Promise<CategoryView[]> {
  try {
    const res = await fetchFn("/api/categories", { cache: "no-store" });
    const body = await res.json();
    return res.ok && Array.isArray(body) ? (body as CategoryView[]) : [];
  } catch {
    return [];
  }
}

export type CreateCategoryResult =
  | { kind: "ok"; category: CategoryView; categories: CategoryView[] }
  | { kind: "error"; message: string };

/** 201 (baru) dan 200 (nama sama sudah ada) diperlakukan sama. */
export async function createCategory(
  label: string,
  categories: CategoryView[],
  fetchFn: FetchLike = fetch,
): Promise<CreateCategoryResult> {
  const fallback = "Kategori belum bisa dibuat, coba lagi.";
  try {
    const res = await fetchFn("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: label.trim() }),
    });
    const body = await res.json().catch(() => null);
    if (!res.ok || typeof body?.slug !== "string") {
      const message = typeof body?.message === "string" && body.message.trim() ? body.message.trim() : fallback;
      return { kind: "error", message };
    }
    const category = body as CategoryView;
    const exists = categories.some((c) => c.slug === category.slug);
    return { kind: "ok", category, categories: exists ? categories : [...categories, category] };
  } catch {
    return { kind: "error", message: fallback };
  }
}
