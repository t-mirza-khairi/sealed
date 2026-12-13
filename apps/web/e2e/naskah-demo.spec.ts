import { expect, test, type Page } from "@playwright/test";

// Naskah demo (bagian 9 dokumen desain) lewat tombol "Coba demo", dari Brief sampai Paket Bukti.
// Tanpa GEMINI_API_KEY, Penjaga Scope memakai jalur cadangan; Freelancer tetap memilih label sendiri.

const CLIENT_NAME = "Rina (Kedai Kopi Senja)";

async function viewAs(page: Page, role: "Klien" | "Freelancer") {
  await page.getByRole("group", { name: "Lihat sebagai" }).getByRole("button", { name: role, exact: true }).click();
  await page.waitForURL(role === "Klien" ? /\/p\/[^/]+/ : /\/projects\/\d+$/);
}

async function uploadSampleAndSend(page: Page, milestone: "Konsep" | "Final") {
  // Tombol contoh muncul per kartu setelah fetch masing-masing, jadi selalu cari di kartu Milestone-nya.
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: milestone, exact: true }) });
  await card.getByRole("button", { name: "Pakai gambar contoh" }).click();
  await expect(card.getByRole("status").filter({ hasText: "Gambar contoh terunggah." })).toBeVisible();
  await card.getByRole("button", { name: "Kirim milestone" }).click();
  await expect(page.getByText("Milestone terkirim ke Klien.")).toBeVisible();
}

test("naskah demo: Brief sampai file asli terunduh dan Paket Bukti", async ({ page }) => {
  // Beranda → Coba demo: sesi Klien di Brief Salinan Demo dengan 3 Penawaran.
  await page.goto("/");
  await page.getByRole("button", { name: "Coba demo" }).first().click();
  await page.waitForURL(/\/briefs\/\d+$/);
  await expect(page.getByRole("heading", { name: "Perbandingan Penawaran (3)" })).toBeVisible();

  await page.getByRole("button", { name: "Pilih Penawaran" }).first().click();
  await page.waitForURL(/\/p\/[^/]+$/);
  const projectLink = new URL(page.url()).pathname;

  // Freelancer mengirim Kontrak yang sudah terisi dari Penawaran.
  await viewAs(page, "Freelancer");
  await page.getByRole("button", { name: "Kirim kontrak" }).click();
  await expect(page.getByText("Kontrak dikirim ke Klien")).toBeVisible();

  // Klien menyetujui Kontrak.
  await viewAs(page, "Klien");
  await page.goto(`${projectLink}/kontrak`);
  await page.getByPlaceholder(`Contoh: ${CLIENT_NAME}`).fill(CLIENT_NAME);
  await page.getByRole("button", { name: "Setujui Kontrak" }).click();
  await expect(page.getByText("Kontrak berhasil disetujui dan sekarang terkunci.")).toBeVisible();
  // ID Milestone global di DB, jadi ambil dari navigasi proyek Klien.
  const nav = page.getByRole("navigation", { name: "Bagian proyek Klien" });
  const conceptPage = await nav.getByRole("link", { name: /1\. Konsep/ }).getAttribute("href");
  const finalPage = await nav.getByRole("link", { name: /2\. Final/ }).getAttribute("href");

  // Freelancer mengirim Milestone konsep.
  await viewAs(page, "Freelancer");
  await uploadSampleAndSend(page, "Konsep");

  // Klien menaruh pin "sekalian desain stiker" dan mengirim Paket Revisi.
  await viewAs(page, "Klien");
  await page.goto(conceptPage!);
  await page.getByRole("button", { name: "Tambah Permintaan di concept-1.png" }).first().click();
  await page.getByPlaceholder("Apa yang perlu diubah di titik ini?").fill("sekalian desain stiker");
  await page.getByRole("button", { name: "Kirim Paket Revisi" }).click();
  await expect(page.getByText("Paket Revisi terkirim.")).toBeVisible();

  // Freelancer mengonfirmasi label Di luar scope dengan harga (saran AI tidak langsung ke Klien).
  await viewAs(page, "Freelancer");
  await page.getByLabel("Label final").selectOption({ label: "Di luar scope" });
  await page.getByLabel("Harga (Rp)", { exact: true }).fill("150000");
  await page.getByRole("button", { name: "Konfirmasi dan kirim ke Klien" }).click();
  await expect(page.getByText("Menunggu jawaban Klien atas Paket Revisi.")).toBeVisible();

  // Klien setuju: Addendum + Tagihan Rp 150.000.
  await viewAs(page, "Klien");
  await page.goto(conceptPage!);
  await expect(page.getByText("Di luar scope: sekalian desain stiker").first()).toBeVisible();
  await page.getByText("Setuju", { exact: true }).click();
  await page.getByRole("button", { name: "Kirim jawaban" }).click();
  await expect(page.getByText("Jawaban terkirim ke Freelancer.")).toBeVisible();

  // Freelancer mengunggah hasil Addendum lalu mengirim ulang konsep.
  await viewAs(page, "Freelancer");
  await uploadSampleAndSend(page, "Konsep");

  // Klien memilih konsep lalu menyetujui Milestone.
  await viewAs(page, "Klien");
  await page.goto(conceptPage!);
  await page.getByRole("button", { name: "Pilih", exact: true }).first().click();
  await page.getByRole("button", { name: "Setujui konsep terpilih" }).click();
  await expect(page.getByText("Milestone disetujui. Tagihan sudah terbit.")).toBeVisible();

  // Freelancer mengunggah final lalu mengirimnya.
  await viewAs(page, "Freelancer");
  await uploadSampleAndSend(page, "Final");

  // Klien menyetujui Milestone final.
  await viewAs(page, "Klien");
  await page.goto(finalPage!);
  await page.getByRole("button", { name: "Setujui Milestone" }).click();
  await expect(page.getByText("Tagihan sudah terbit.")).toBeVisible();

  // Garis keras: final sudah disetujui, tapi Tagihan belum lunas, jadi file asli tetap tersegel.
  await page.reload();
  await expect(page.getByText("final.png").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Unduh file asli" })).toHaveCount(0);

  // Tagihan: buat QRIS lalu "Simulasikan bayar" untuk setiap Tagihan.
  await page.goto(`${projectLink}/tagihan`);
  await expect(page.getByText("Mode uji (sandbox), tidak ada uang sungguhan").first()).toBeVisible();
  for (let paid = 0; paid < 2; paid++) {
    // Halaman Tagihan dimuat ulang tiap putaran, jadi Tagihan terbuka berikutnya otomatis aktif.
    await page.getByRole("button", { name: /^Bayar via QRIS/ }).click();
    await page.getByRole("button", { name: "Simulasikan bayar" }).click();
    await expect(page.getByText("Tagihan lunas dan tercatat di Paket Bukti.")).toBeVisible();

    if (paid === 0) {
      // Satu Tagihan masih terbuka: tombol unduh belum boleh ada di Milestone mana pun.
      for (const milestonePage of [conceptPage!, finalPage!]) {
        await page.goto(milestonePage);
        await expect(page.getByText(/concept-1\.png|final\.png/).first()).toBeVisible();
        await expect(page.getByRole("button", { name: "Unduh file asli" })).toHaveCount(0);
      }
      await page.goto(`${projectLink}/tagihan`);
    }
  }
  await expect(page.getByText("Semua Tagihan lunas").first()).toBeVisible();

  // Semua lunas: "Unduh file asli" muncul dan presigned URL dari API membalas 200.
  await page.goto(finalPage!);
  const download = page.getByRole("button", { name: "Unduh file asli" }).first();
  await expect(download).toBeVisible();
  const [presign] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && /\/files\/\d+\/download$/.test(r.url())),
    download.click(),
  ]);
  expect(presign.status()).toBe(200);
  const { url } = (await presign.json()) as { url: string };
  const original = await page.request.get(url);
  expect(original.status()).toBe(200);
  expect((await original.body()).byteLength).toBeGreaterThan(0);

  // Paket Bukti tampil dengan rantai sampai pelunasan.
  await page.goto(`${projectLink}/paket-bukti`);
  await expect(page.getByRole("heading", { level: 1, name: /Paket Bukti/ })).toBeVisible();
  await expect(page.getByText("Tagihan lunas via QRIS").first()).toBeVisible();
});
