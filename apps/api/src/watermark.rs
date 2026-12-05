//! Preview ber-watermark: gambar dikecilkan, latar transparan jadi putih, lalu teks diagonal
//! berulang "Sealed · PREVIEW · {nama proyek}" digambar dengan font bitmap 8×8 (tanpa file font).

use std::io::Cursor;

use font8x8::{UnicodeFonts, BASIC_FONTS, LATIN_FONTS};
use image::{codecs::jpeg::JpegEncoder, ImageFormat, ImageReader, Limits, Rgb, RgbImage};

/// Sisi terpanjang preview.
const PREVIEW_MAX: u32 = 800;

/// `None` bila byte bukan PNG/JPG yang bisa dibaca.
pub fn preview(original: &[u8], project_name: &str) -> Option<Vec<u8>> {
    let mut reader = ImageReader::new(Cursor::new(original))
        .with_guessed_format()
        .ok()?;
    if !matches!(reader.format(), Some(ImageFormat::Png | ImageFormat::Jpeg)) {
        return None;
    }
    // Lindungi server dari "bom" dimensi raksasa dalam file kecil.
    let mut limits = Limits::default();
    limits.max_image_width = Some(12_000);
    limits.max_image_height = Some(12_000);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let small = reader
        .decode()
        .ok()?
        .thumbnail(PREVIEW_MAX, PREVIEW_MAX)
        .to_rgba8();

    let mut img = RgbImage::from_fn(small.width(), small.height(), |x, y| {
        let [r, g, b, a] = small.get_pixel(x, y).0;
        let over_white = |c: u8| ((c as u32 * a as u32 + 255 * (255 - a as u32)) / 255) as u8;
        Rgb([over_white(r), over_white(g), over_white(b)])
    });
    stamp(&mut img, &format!("Sealed · PREVIEW · {project_name}"));

    let mut out = Vec::new();
    JpegEncoder::new_with_quality(&mut out, 80)
        .encode_image(&img)
        .ok()?;
    Some(out)
}

fn stamp(img: &mut RgbImage, text: &str) {
    let glyphs: Vec<[u8; 8]> = text
        .chars()
        .take(60)
        .chain("     ".chars())
        .map(|c| {
            BASIC_FONTS
                .get(c)
                .or_else(|| LATIN_FONTS.get(c))
                .or_else(|| BASIC_FONTS.get('?'))
                .unwrap()
        })
        .collect();
    let scale = (img.width().max(img.height()) / 250).max(2) as f32;
    let line_w = glyphs.len() as f32 * 8.0 * scale;
    let line_h = 8.0 * scale * 4.0;
    let (sin, cos) = (-30f32).to_radians().sin_cos();
    for (x, y, px) in img.enumerate_pixels_mut() {
        let (x, y) = (x as f32, y as f32);
        // Koordinat dalam bidang teks yang diputar 30°.
        let u = x * cos - y * sin;
        let v = x * sin + y * cos;
        let row = (v / line_h).floor();
        let u = (u + row * line_w / 3.0).rem_euclid(line_w);
        let v = v.rem_euclid(line_h);
        if v >= 8.0 * scale {
            continue;
        }
        let (gx, gy) = ((u / scale) as usize, (v / scale) as usize);
        let bits = glyphs.get(gx / 8).map_or(0, |g| g[gy]);
        if bits >> (gx % 8) & 1 == 1 {
            // Abu-abu setengah transparan agar terlihat di latar terang maupun gelap.
            for c in &mut px.0 {
                *c = (*c as f32 * 0.55 + 110.0 * 0.45) as u8;
            }
        }
    }
}
