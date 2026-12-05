//! Isi default Kontrak per kategori (dokumen desain bagian 8).

use super::{Milestone, Scope};

pub const REVISION_QUOTA: i32 = 3;
pub const EXTRA_REVISION_PRICE: i64 = 50_000;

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

/// `None` bila kategori bukan salah satu dari tiga kategori MVP.
pub fn scope(category: &str) -> Option<Scope> {
    let (deliverable, initial_concepts, format, exclusions) = match category {
        "graphic_design" => (
            "1 logo final + variasi hitam-putih",
            "3 konsep, Klien memilih 1",
            "PNG transparan, SVG, 3000×3000 px",
            "Kartu nama, stiker, kemasan, mockup tambahan",
        ),
        "illustration" => (
            "1 ilustrasi final berwarna penuh",
            "2 sketsa kasar, Klien memilih 1",
            "PNG dan JPG, 4000×4000 px, 300 dpi",
            "Animasi, ilustrasi tambahan, cetak fisik",
        ),
        "product_photo_editing" => (
            "10 foto produk yang sudah diedit (latar bersih, warna dikoreksi)",
            "2 contoh gaya edit dari 1 foto, Klien memilih 1",
            "JPG 2000×2000 px untuk marketplace",
            "Pemotretan, retouch model, desain banner",
        ),
        _ => return None,
    };
    Some(Scope {
        deliverable: deliverable.into(),
        initial_concepts: initial_concepts.into(),
        format: format.into(),
        revision_quota: format!("{REVISION_QUOTA} Putaran; berikutnya Rp50.000/Putaran"),
        milestones_payment: "50% setelah konsep dipilih, 50% setelah final".into(),
        deadline: "7 hari kerja".into(),
        exclusions: exclusions.into(),
        usage_rights: "Hak pakai penuh untuk Klien setelah lunas".into(),
    })
}
