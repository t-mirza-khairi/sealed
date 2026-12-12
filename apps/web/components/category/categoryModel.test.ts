import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryLabel, createCategory, fetchCategories, filterCategories } from "./categoryModel.ts";

const LIST = [
  { slug: "graphic_design", label: "Desain grafis" },
  { slug: "illustration", label: "Ilustrasi" },
];

function fakeFetch(status: number, body: unknown) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fn = async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(body), { status });
  };
  return { fn, calls };
}

test("categoryLabel memberi label untuk slug yang dikenal", () => {
  assert.equal(categoryLabel(LIST, "illustration"), "Ilustrasi");
});

test("categoryLabel memberi slug itu sendiri untuk Kategori nonaktif", () => {
  assert.equal(categoryLabel(LIST, "kaligrafi_lama"), "kaligrafi_lama");
});

test("fetchCategories mengembalikan daftar dari API, atau kosong saat gagal", async () => {
  const ok = fakeFetch(200, LIST);
  assert.deepEqual(await fetchCategories(ok.fn), LIST);
  assert.equal(ok.calls[0].url, "/api/categories");
  assert.deepEqual(await fetchCategories(fakeFetch(500, { message: "x" }).fn), []);
});

for (const status of [201, 200]) {
  test(`Tambah Kategori: ${status} memilih slug yang dikembalikan dan menambahkannya sekali`, async () => {
    const created = { slug: "desain_web", label: "Desain Web" };
    const { fn, calls } = fakeFetch(status, created);
    const res = await createCategory("  Desain Web ", LIST, fn);
    assert.deepEqual(res, { kind: "ok", category: created, categories: [...LIST, created] });
    assert.equal(calls[0].init?.method, "POST");
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { label: "Desain Web" });
  });
}

test("Tambah Kategori: 200 untuk Kategori yang sudah ada di daftar tidak menggandakannya", async () => {
  const res = await createCategory("ilustrasi", LIST, fakeFetch(200, LIST[1]).fn);
  assert.deepEqual(res, { kind: "ok", category: LIST[1], categories: LIST });
});

test("Tambah Kategori: 409 menampilkan pesan API", async () => {
  const message = "Kategori itu sudah dinonaktifkan.";
  const res = await createCategory("Kaligrafi", LIST, fakeFetch(409, { message }).fn);
  assert.deepEqual(res, { kind: "error", message });
});

test("filterCategories mencocokkan label tanpa beda huruf besar-kecil dan spasi ganda", () => {
  const list = [...LIST, { slug: "desain_web", label: "Desain Web" }];
  assert.deepEqual(filterCategories(list, "  desain   W "), [list[2]]);
  assert.deepEqual(filterCategories(list, "DESAIN").map((c) => c.slug), ["graphic_design", "desain_web"]);
});

test("filterCategories memberi seluruh daftar untuk kueri kosong dan kosong bila tak ada yang cocok", () => {
  assert.deepEqual(filterCategories(LIST, "   "), LIST);
  assert.deepEqual(filterCategories(LIST, "kaligrafi"), []);
});
