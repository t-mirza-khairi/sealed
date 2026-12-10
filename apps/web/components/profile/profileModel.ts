import type { Category } from "../dashboard/types.ts";

// Kontrak GET /api/profile dan GET /api/freelancers/{id} (docs/api.md, "Profil Freelancer").
export type PortfolioItem = { id: number; kind: "image" | "link"; url: string };

export type FreelancerProfile = {
  id: number;
  full_name: string;
  city: string | null;
  category: Category | null;
  portfolio: PortfolioItem[];
};

export type ProfileField = "full_name" | "city" | "category";

const CATEGORIES: Category[] = ["graphic_design", "illustration", "product_photo_editing"];

// Aturan sama dengan API agar pesan muncul sebelum request.
export function validateProfileInput(input: Record<ProfileField, string>):
  | { ok: true; payload: { full_name: string; city: string; category: Category } }
  | { ok: false; errors: Partial<Record<ProfileField, string>> } {
  const full_name = input.full_name.trim();
  const city = input.city.trim();
  const errors: Partial<Record<ProfileField, string>> = {};
  if (!full_name || full_name.length > 200) errors.full_name = "Nama wajib diisi (maks 200 karakter).";
  if (!city || city.length > 100) errors.city = "Kota wajib diisi (maks 100 karakter).";
  if (!CATEGORIES.includes(input.category as Category)) errors.category = "Pilih kategori keahlian.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, payload: { full_name, city, category: input.category as Category } };
}

export function validatePortfolioLink(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const url = raw.trim();
  if (!/^https?:\/\/\S+$/.test(url) || url.length > 500) {
    return { ok: false, error: "Link harus diawali https:// atau http:// tanpa spasi." };
  }
  return { ok: true, url };
}
