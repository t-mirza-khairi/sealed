import { test } from "node:test";
import assert from "node:assert/strict";
import { ADDENDUM_STAPLE, CARD_BOXES, WORLD_UNIT, boxSizeToThree, elementToThree, poseAt, type PoseVariant } from "../pose.ts";
import { PAPER_THICKNESS, SHEET_CURL, paperCurlZ } from "./paperMaterial.ts";
import { ADDENDUM_CONTENT, INVOICE_CONTENT } from "./stageCopy.ts";
import { createStapleGeometry } from "./stapleGeometry.ts";
import { HERO_THEME, contrastRatio } from "./theme.ts";

test("Addendum box uses A4 portrait ratio", () => {
  const { width, height } = CARD_BOXES.addendum;
  assert.ok(Math.abs(height / width - 1.414) < 0.01, `ratio ${height / width}`);
});

test("createStapleGeometry is a deterministic bent wire resting on the sheet", () => {
  const [length, height, radius] = [0.22, 0.014, 0.008];
  const a = createStapleGeometry(length, height, radius);
  const b = createStapleGeometry(length, height, radius);
  assert.deepEqual(a.attributes.position.array, b.attributes.position.array);
  for (const name of ["position", "normal", "uv"] as const) {
    for (const v of a.attributes[name].array) assert.ok(Number.isFinite(v), `${name} has ${v}`);
  }
  for (const v of a.attributes.uv.array) assert.ok(v >= 0 && v <= 1, `uv ${v}`);

  a.computeBoundingBox();
  const { min, max } = a.boundingBox!;
  const want = [
    [min.x, -length / 2 - radius],
    [max.x, length / 2 + radius],
    [min.y, -radius],
    [max.y, radius],
    [min.z, 0], // kaki staples masuk kertas tepat di muka lembar
    [max.z, height + radius],
  ];
  for (const [got, expected] of want) assert.ok(Math.abs(got - expected) < 1e-4, `${got} != ${expected}`);
  a.dispose();
  b.dispose();
});

/** Titik di bidang lokal Addendum (unit dunia) dilihat dari bidang lokal Kontrak. Keduanya berputar hanya di Y saat diam. */
function addendumPointOnContract(p: number, variant: PoseVariant, local: readonly [number, number]) {
  const s = poseAt(p, variant);
  const a = elementToThree(s.addendum, CARD_BOXES.addendum);
  const c = elementToThree(s.contract, CARD_BOXES.contract);
  const t = a.rotation[1];
  const wx = a.position[0] + Math.cos(t) * local[0] * a.scale - c.position[0];
  const wy = a.position[1] + local[1] * a.scale - c.position[1];
  const wz = a.position[2] - Math.sin(t) * local[0] * a.scale - c.position[2];
  const u = c.rotation[1];
  return {
    x: (Math.cos(u) * wx - Math.sin(u) * wz) / c.scale,
    y: wy / c.scale,
    z: (Math.sin(u) * wx + Math.cos(u) * wz) / c.scale,
  };
}

test("once landed the Addendum stays stapled to the Kontrak sheet in every variant", () => {
  const [contractW, contractH] = boxSizeToThree(CARD_BOXES.contract);
  const [w, h] = boxSizeToThree(CARD_BOXES.addendum);
  const staple = [ADDENDUM_STAPLE.x * WORLD_UNIT, -ADDENDUM_STAPLE.y * WORLD_UNIT] as const;
  assert.ok(staple[0] < -w / 4 && staple[1] > h / 4, "staple sits in the Addendum's top-left corner");

  for (const variant of ["desktop", "mobile", "reduced"] as const) {
    for (const p of [0.6, 0.64, 0.68, 0.72, 0.8, 0.9, 1]) {
      const s = poseAt(p, variant);
      assert.equal(s.addendum.rotateY, s.contract.rotateY, `${variant} rotateY at p=${p}`);
      assert.equal(s.addendum.scale, s.contract.scale, `${variant} scale at p=${p}`);
      assert.equal(s.addendum.rotateZ, 0);

      const pin = addendumPointOnContract(p, variant, staple);
      assert.ok(Math.abs(pin.x) < contractW / 2 - 0.08, `${variant} staple off Kontrak x=${pin.x} at p=${p}`);
      assert.ok(Math.abs(pin.y) < contractH / 2 - 0.08, `${variant} staple off Kontrak y=${pin.y} at p=${p}`);

      // Muka belakang Addendum di depan muka Kontrak (termasuk lengkungnya), tapi tidak melayang.
      const back = pin.z - PAPER_THICKNESS / 2;
      const contractFront = PAPER_THICKNESS / 2 + paperCurlZ(contractW / 2, -contractH / 2, contractW, contractH, SHEET_CURL);
      assert.ok(back >= contractFront, `${variant} Addendum sinks into Kontrak: ${back} < ${contractFront}`);
      assert.ok(back - PAPER_THICKNESS / 2 < 0.08, `${variant} Addendum floats: gap ${back}`);
    }
  }
});

test("Addendum drops onto the Kontrak from above, and on narrow screens the bundle clears the Preview", () => {
  const gap = (p: number) => poseAt(p).addendum.z - poseAt(p).contract.z;
  assert.ok(gap(0.55) > gap(0.6) + 20, `no drop: ${gap(0.55)} vs ${gap(0.6)}`);

  // Tahap Addendum: reduced menampilkan pose akhirnya sejak caption .54.
  for (const [variant, p] of [["mobile", 0.64], ["reduced", 0.54]] as const) {
    const s = poseAt(p, variant);
    assert.ok(s.contract.z > s.preview.z, `${variant} Kontrak behind Preview`);
    // Setelah itu bundel kembali ke belakang agar Preview dan segel bebas.
    assert.ok(poseAt(0.8, variant).addendum.z < 0, `${variant} bundle still in front`);
  }
});

test("on narrow screens the bundle passes through the Preview plane only in a brief window", () => {
  const [w] = boxSizeToThree(CARD_BOXES.contract);
  // Di luar jendela maju (.54–.56) dan mundur (.64–.667), seluruh Kontrak ada di satu sisi foto.
  const holds = [[0.56, 0.64], [0.667, 0.9]] as const;
  for (const [from, to] of holds) {
    for (let i = 0; i <= 40; i++) {
      const p = from + ((to - from) * i) / 40;
      const s = poseAt(p, "mobile");
      const c = elementToThree(s.contract, CARD_BOXES.contract);
      const reach = Math.abs(Math.sin(c.rotation[1])) * (w / 2) * c.scale + PAPER_THICKNESS;
      const distance = Math.abs(c.position[2] - elementToThree(s.preview, CARD_BOXES.preview).position[2]);
      assert.ok(distance >= reach, `Kontrak slices the Preview at p=${p.toFixed(3)}: ${distance} < ${reach}`);
    }
  }
});

test("Addendum shows Disetujui Klien only once approved", () => {
  assert.equal(ADDENDUM_CONTENT.approvedLabel, "Disetujui Klien");
  assert.equal(poseAt(0.6).addendum.approvedOpacity, 0);
  assert.equal(poseAt(0.63).addendum.approvedOpacity, 1);
});

test("Addendum nominal is the same as its Tagihan", () => {
  const bill = INVOICE_CONTENT.items.find((i) => i.label === `Tagihan ${ADDENDUM_CONTENT.label}`);
  assert.ok(bill, "Tagihan Addendum missing from Pembayaran");
  assert.equal(bill.amount, ADDENDUM_CONTENT.amount);
  assert.equal(ADDENDUM_CONTENT.amountLabel, `+ Rp${bill.amount.toLocaleString("id-ID")}`);
});

test("staple metal stands out from paper in light and dark modes", () => {
  for (const mode of ["light", "dark"] as const) {
    const theme = HERO_THEME[mode];
    const ratio = contrastRatio(theme.stapleMetal, theme.paper);
    assert.ok(ratio >= 3, `${mode} staple contrast ${ratio.toFixed(2)} < 3`);
  }
});
