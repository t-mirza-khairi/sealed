import { test } from "node:test";
import assert from "node:assert/strict";
import { generateDemoQrDataUrl } from "../../../lib/hero-qr.ts";
import {
  CARD_BOXES,
  KEY_LIGHT_THREE,
  SCENE_PERSPECTIVE,
  SCENE_SIZE,
  WORLD_UNIT,
  cameraToThree,
  elementToThree,
  poseAt,
  type CameraPose,
  type CardBox,
  type ElementPose,
} from "../pose.ts";
import { RANGES } from "../timeline.ts";
import { ADDENDUM_CONTENT, DEMO_QR_PAYLOAD, EVIDENCE_CONTENT, INVOICE_CONTENT } from "./stageCopy.ts";
import { CONFIRMED_CHIP_BOX, PREVIEW_PRINT } from "./previewLayout.ts";
import { generateStampFrameTextureData } from "./stampMaterial.ts";
import { HERO_THEME, litPaperLuminance } from "./theme.ts";

test("generateDemoQrDataUrl returns valid PNG data URL for non-link demo payload", async () => {
  assert.equal(DEMO_QR_PAYLOAD, "SEALED-DEMO-INV-0001");
  assert.ok(!/^https?:\/\//i.test(DEMO_QR_PAYLOAD), "demo QR payload must not be a payment link");

  const dataUrl = await generateDemoQrDataUrl();
  assert.ok(dataUrl.startsWith("data:image/png;base64,"), "expected PNG data URL");

  const pngBytes = Buffer.from(dataUrl.slice("data:image/png;base64,".length), "base64");
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(pngBytes.subarray(0, 8).equals(pngMagic), "decoded bytes must be a valid PNG");
  assert.ok(pngBytes.length > 200, "QR PNG payload unexpectedly small");
});

test("stage 8-9 and 11 copy keeps consistent nominals and non-escrow GLOSSARY terms", () => {
  const sum = INVOICE_CONTENT.items.reduce((acc, item) => acc + item.amount, 0);
  assert.equal(INVOICE_CONTENT.items[0].amount, 600_000);
  assert.equal(INVOICE_CONTENT.items[1].amount, 150_000);
  assert.equal(sum, 750_000);
  assert.equal(sum, INVOICE_CONTENT.totalAmount);
  assert.equal(ADDENDUM_CONTENT.amount, INVOICE_CONTENT.items[1].amount);
  assert.equal(INVOICE_CONTENT.totalLabel, "Rp750.000");
  assert.equal(INVOICE_CONTENT.items[0].amountLabel, "Rp600.000");
  assert.equal(INVOICE_CONTENT.items[1].amountLabel, "Rp150.000");
  assert.equal(ADDENDUM_CONTENT.amountLabel, "+ Rp150.000");

  const allText = [
    ADDENDUM_CONTENT.label,
    ADDENDUM_CONTENT.title,
    ADDENDUM_CONTENT.amountLabel,
    ADDENDUM_CONTENT.approvedLabel,
    INVOICE_CONTENT.label,
    INVOICE_CONTENT.totalLabel,
    ...INVOICE_CONTENT.items.flatMap((i) => [i.label, i.amountLabel]),
    INVOICE_CONTENT.stampLabel,
    EVIDENCE_CONTENT.title,
    EVIDENCE_CONTENT.subtitle,
  ]
    .join(" ")
    .toLowerCase();

  for (const forbidden of ["saldo", "dana ditahan", "escrow", "invoice", "audit log", "amandemen"]) {
    assert.ok(!allText.includes(forbidden), `forbidden term "${forbidden}" found in hero copy`);
  }
});

test("generateStampFrameTextureData is deterministic with clear interior and uneven blotchy ink border", () => {
  const w = 128;
  const h = 48;
  const a = generateStampFrameTextureData(w, h);
  const b = generateStampFrameTextureData(w, h);
  assert.equal(a.length, w * h * 4);
  assert.deepEqual(a, b);

  // Piksel bagian dalam harus tetap bening penuh agar teks kartu tidak tertutup.
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  assert.equal(a[(cy * w + cx) * 4 + 3], 0);

  // Bagian bingkai harus bertinta dengan alpha stempel karet yang tidak seragam.
  const borderAlphas: number[] = [];
  for (let x = 8; x < w - 8; x++) {
    for (let y = 2; y <= 6; y++) {
      borderAlphas.push(a[(y * w + x) * 4 + 3]);
    }
  }
  const inked = borderAlphas.filter((alpha) => alpha > 0);
  assert.ok(inked.length > 20, "stamp border must contain visible ink pixels");
  assert.ok(Math.max(...inked) - Math.min(...inked) >= 40, "stamp border should show uneven ink texture");
});

test("physical lighting changes across both back and front faces during invoice flip in light and dark modes", () => {
  const normalAt = (rotateYDeg: number, side: 1 | -1): readonly [number, number, number] => {
    const rad = (rotateYDeg * Math.PI) / 180;
    return [side * Math.sin(rad), 0, side * Math.cos(rad)];
  };

  const p64 = poseAt(0.64).invoice.rotateY; // 180° (back face straight)
  const p66 = poseAt(0.66).invoice.rotateY; // ~141° (back face turning toward top-left key light)
  const p69 = poseAt(0.69).invoice.rotateY; // ~38° (front face turned away from key light)
  const p72 = poseAt(0.72).invoice.rotateY; // 0° (front face straight)

  assert.ok(p64 > 90 && p66 > 90 && p66 < p64);
  assert.ok(p69 < 90 && p69 > p72 && p72 === 0);

  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const backStart = litPaperLuminance(theme, normalAt(p64, -1), KEY_LIGHT_THREE);
    const backMid = litPaperLuminance(theme, normalAt(p66, -1), KEY_LIGHT_THREE);
    const frontMid = litPaperLuminance(theme, normalAt(p69, 1), KEY_LIGHT_THREE);
    const frontEnd = litPaperLuminance(theme, normalAt(p72, 1), KEY_LIGHT_THREE);

    assert.notEqual(backStart, backMid, `${mode} back face luminance must change during first half of flip`);
    assert.ok(backMid > backStart, `${mode} back face turning toward top-left light must brighten`);
    assert.notEqual(frontMid, frontEnd, `${mode} front face luminance must change during second half of flip`);
    assert.ok(frontEnd > frontMid, `${mode} front face turning from right toward viewer must brighten`);
  }
});

function projectCornerThree(
  cx: number,
  cy: number,
  box: CardBox,
  el: ElementPose,
  cam: CameraPose,
): readonly [number, number] {
  const pose = elementToThree(el, box);
  const c = cameraToThree(cam);
  let x = (cx - box.width / 2) * WORLD_UNIT * pose.scale;
  let y = -(cy - box.height / 2) * WORLD_UNIT * pose.scale;
  let z = 0;

  const [rx, ry, rz] = pose.rotation;
  [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
  [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
  [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];

  x += pose.position[0] - c.position[0];
  y += pose.position[1] - c.position[1];
  z += pose.position[2] - c.position[2];

  const [crx, cry] = c.rotation;
  [x, z] = [x * Math.cos(-cry) + z * Math.sin(-cry), -x * Math.sin(-cry) + z * Math.cos(-cry)];
  [y, z] = [y * Math.cos(-crx) - z * Math.sin(-crx), y * Math.sin(-crx) + z * Math.cos(-crx)];

  const d = SCENE_PERSPECTIVE * WORLD_UNIT;
  const ox = (c.perspectiveOriginX / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const oyDown = (c.perspectiveOriginY / 100 - 0.5) * SCENE_SIZE * WORLD_UNIT;
  const screenWorldX = ox + (x * d) / -z;
  const screenWorldYDown = oyDown + (-y * d) / -z;
  return [375 / 2 + 0.75 * (screenWorldX / WORLD_UNIT), 667 / 2 + 0.75 * (screenWorldYDown / WORLD_UNIT)];
}

test("mobile three.js projection keeps stage 8-9 and 11 cards within 375x667 viewport", () => {
  const checkpoints = Array.from({ length: 47 }, (_, i) => 0.54 + i * 0.01);
  for (const p of checkpoints) {
    const s = poseAt(p, "mobile");
    const cards: ReadonlyArray<readonly [string, CardBox, ElementPose]> = [
      ["addendum", CARD_BOXES.addendum, s.addendum],
      ["invoice", CARD_BOXES.invoice, s.invoice],
      ["evidence", CARD_BOXES.evidence, s.evidence],
    ];
    for (const [name, box, el] of cards) {
      if (el.opacity <= 0) continue;
      for (const [cx, cy] of [
        [0, 0],
        [box.width, 0],
        [0, box.height],
        [box.width, box.height],
      ]) {
        const [x, y] = projectCornerThree(cx, cy, box, el, s.camera);
        assert.ok(x >= 0 && x <= 375, `${name} overflows 375px width at p=${p}: x=${x.toFixed(1)}`);
        assert.ok(y >= 0 && y <= 667, `${name} overflows 667px height at p=${p}: y=${y.toFixed(1)}`);
      }
    }
  }
  assert.equal(poseAt(1, "mobile").camera.y, -40);
});

/** Tinggi tepi atas (0) atau bawah (box.height) sebuah kartu di layar, sebagai garis lurus antar dua sudutnya. */
function screenEdge(cy: number, box: CardBox, el: ElementPose, cam: CameraPose) {
  const [a, b] = [0, box.width].map((cx) => projectCornerThree(cx, cy, box, el, cam)).sort((m, n) => m[0] - n[0]);
  return { left: a[0], right: b[0], y: (x: number) => a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]) };
}

type Edge = ReturnType<typeof screenEdge>;

/** Pastikan `lower` tidak naik melewati `upper` di rentang x tempat keduanya bertemu. */
function assertStacked(upper: Edge, lower: Edge, message: string) {
  const left = Math.max(upper.left, lower.left);
  const right = Math.min(upper.right, lower.right);
  if (left >= right) return;
  for (const x of [left, right]) assert.ok(lower.y(x) >= upper.y(x), `${message}: ${lower.y(x).toFixed(1)} < ${upper.y(x).toFixed(1)}`);
}

// Perbandingan tinggi di layar tidak bergantung ukuran viewport, jadi proyeksi 375px juga berlaku untuk desktop.
test("on screen the landed receipt stays below the confirmed label chip", () => {
  for (const variant of ["desktop", "mobile", "reduced"] as const) {
    // shortcut: selama berputar masuk (.64–.72) struk boleh sesaat melintasi chip; hanya posisi mendarat yang dijaga.
    for (let i = 0; i <= 160; i++) {
      const p = RANGES.invoice.flip[1] + i * 0.001;
      const s = poseAt(p, variant);
      if (s.invoice.opacity <= 0 || s.confirmedChip.opacity <= 0.05) continue;
      const chip = { ...s.confirmedChip, z: s.preview.z + s.confirmedChip.z };
      assertStacked(
        screenEdge(CONFIRMED_CHIP_BOX.height, CONFIRMED_CHIP_BOX, chip, s.camera),
        screenEdge(0, CARD_BOXES.invoice, s.invoice, s.camera),
        `${variant} receipt covers the chip at p=${p.toFixed(3)}`,
      );
    }
  }
});

test("on narrow screens the landed Addendum stays above the Preview file name", () => {
  // Tepi atas teks keterangan: dasar teks di captionY, setinggi ±0.145 unit (fontSize 0.12).
  const captionTop = SCENE_SIZE / 2 - (PREVIEW_PRINT.captionY + 0.145) / WORLD_UNIT;
  // Tahap Addendum: reduced menampilkan pose akhirnya sejak caption .54.
  for (const [variant, from, to] of [["mobile", 0.6, 0.64], ["reduced", 0.54, 0.62]] as const) {
    for (let i = 0; i <= 20; i++) {
      const p = from + ((to - from) * i) / 20;
      const s = poseAt(p, variant);
      assert.ok(s.addendum.z > s.preview.z, `${variant} Addendum is not in front at p=${p}`);
      assertStacked(
        screenEdge(CARD_BOXES.addendum.height, CARD_BOXES.addendum, s.addendum, s.camera),
        screenEdge(captionTop, CARD_BOXES.preview, s.preview, s.camera),
        `${variant} Addendum covers the file name at p=${p.toFixed(3)}`,
      );
    }
  }
});

/** Tepi atas headline di layar 375×667, diukur dari halaman asli. */
const HEADLINE_TOP_375 = 480;

test("on 375px layouts the landed Paket Bukti folder sits between the Preview file name and the headline", () => {
  // Nama file berlabuh di dasarnya (anchorY bottom) pada captionY, dan selebar kira-kira x 18–115 di cetakan.
  const captionBottom = SCENE_SIZE / 2 - PREVIEW_PRINT.captionY / WORLD_UNIT;
  const box = CARD_BOXES.evidence;
  // Mobile diperiksa saat kamera penutup hampir selesai naik; reduced menampilkan pose akhir sejak caption .9.
  for (const [variant, from] of [["mobile", 0.99], ["reduced", 0.9]] as const) {
    for (let i = 0; i <= 20; i++) {
      const p = from + ((1 - from) * i) / 20;
      const s = poseAt(p, variant);
      assert.equal(s.evidence.opacity, 1);
      const nameY = Math.max(...[18, 115].map((x) => projectCornerThree(x, captionBottom, CARD_BOXES.preview, s.preview, s.camera)[1]));
      for (const x of [0, box.width]) {
        const top = projectCornerThree(x, 0, box, s.evidence, s.camera)[1];
        const bottom = projectCornerThree(x, box.height, box, s.evidence, s.camera)[1];
        assert.ok(top >= nameY, `${variant} folder covers the file name at p=${p}: ${top.toFixed(1)} < ${nameY.toFixed(1)}`);
        assert.ok(bottom <= HEADLINE_TOP_375, `${variant} folder hits the headline at p=${p}: ${bottom.toFixed(1)}`);
      }
    }
  }
});
