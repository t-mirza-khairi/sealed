//! Isi default Kontrak (dokumen desain bagian 8); butir scope per Kategori ada di tabel `categories`.

use super::{Milestone, Scope};

pub const REVISION_QUOTA: i32 = 3;
pub const EXTRA_REVISION_PRICE: i64 = 50_000;

/// Isi default butir scope (deliverable, konsep awal, format, pengecualian) untuk Kategori
/// baru buatan Klien; Freelancer menyesuaikannya di Kontrak. Tiga Kategori awal di seed migrasi.
pub const GENERIC_SCOPE: [&str; 4] = [
    "Hasil akhir sesuai Brief",
    "1 konsep awal, Klien memberi masukan",
    "File digital sesuai kesepakatan dengan Klien",
    "Pekerjaan di luar Brief",
];

pub fn milestones() -> Vec<Milestone> {
    vec![
        Milestone {
            title: "Konsep".into(),
            percent: 50,
        },
        Milestone {
            title: "Final".into(),
            percent: 50,
        },
    ]
}

/// Isi default butir scope dari tabel `categories`, termasuk Kategori nonaktif agar Brief
/// lama tetap bisa jadi Proyek. `None` hanya bila slug tidak ada.
pub async fn scope(
    db: impl sqlx::PgExecutor<'_>,
    category: &str,
) -> Result<Option<Scope>, sqlx::Error> {
    let row = sqlx::query!(
        "SELECT deliverable, initial_concepts, format, exclusions FROM categories WHERE slug = $1",
        category
    )
    .fetch_optional(db)
    .await?;
    Ok(row.map(|r| Scope {
        deliverable: r.deliverable,
        initial_concepts: r.initial_concepts,
        format: r.format,
        revision_quota: format!("{REVISION_QUOTA} Putaran; berikutnya Rp50.000/Putaran"),
        milestones_payment: "50% setelah konsep dipilih, 50% setelah final".into(),
        deadline: "7 hari kerja".into(),
        exclusions: r.exclusions,
        usage_rights: "Hak pakai penuh untuk Klien setelah lunas".into(),
    }))
}
