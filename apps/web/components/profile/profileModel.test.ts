import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePortfolioLink, validateProfileInput } from "./profileModel.ts";

test("profil valid dipangkas dan siap dikirim ke PUT /api/profile", () => {
  const result = validateProfileInput({
    full_name: "  Dimas Pratama ",
    city: " Malang ",
    category: "illustration",
  });
  assert.deepEqual(result, {
    ok: true,
    payload: { full_name: "Dimas Pratama", city: "Malang", category: "illustration" },
  });
});

test("profil tanpa kota atau dengan kategori asing ditolak per kolom", () => {
  const result = validateProfileInput({ full_name: "", city: "   ", category: "video" });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual(Object.keys(result.errors).sort(), ["category", "city", "full_name"]);
  }
});

test("link portofolio hanya http atau https tanpa spasi", () => {
  assert.deepEqual(validatePortfolioLink(" https://www.behance.net/dimas "), {
    ok: true,
    url: "https://www.behance.net/dimas",
  });
  for (const bad of ["", "behance.net/dimas", "javascript:alert(1)", "https://a b.com"]) {
    assert.equal(validatePortfolioLink(bad).ok, false, bad);
  }
});
