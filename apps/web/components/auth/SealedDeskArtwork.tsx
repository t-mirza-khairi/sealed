import { Check } from "lucide-react";
import styles from "./auth-form.module.css";

/**
 * Panel ilustrasi kanan "Meja Kerja Tersegel" di halaman Masuk & Daftar.
 * Dokumen fisik mempertahankan kertas putih bersih di mode terang maupun gelap (Dim-Room Paper Rule).
 */
export function SealedDeskArtwork() {
  return (
    <aside className={styles.visualPane} aria-label="Ilustrasi alur kerja Sealed">
      <div className={styles.concentricLayer} aria-hidden="true">
        <svg viewBox="0 0 560 640" preserveAspectRatio="xMaxYMid slice" className={styles.concentricSvg}>
          <circle cx="520" cy="320" r="465" className={styles.arcOuter} />
          <circle cx="520" cy="320" r="360" className={styles.arcMid} />
          <circle cx="520" cy="320" r="255" className={styles.arcInner} />
        </svg>
      </div>

      <div className={styles.artifactStage}>
        <svg
          viewBox="0 0 420 340"
          className={styles.deskIllustration}
          role="img"
          aria-label="Ilustrasi meja kerja Sealed: lembar Kontrak bertanda tangan tinta biru, amplop Penawaran, dan pratinjau file yang tersegel sampai pembayaran lunas"
        >
          <defs>
            <filter id="sealed-artifact-shadow" x="-18%" y="-14%" width="140%" height="142%">
              <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#1d1d1f" floodOpacity="0.14" />
            </filter>
            <filter id="sealed-card-shadow-sm" x="-20%" y="-20%" width="140%" height="150%">
              <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#1d1d1f" floodOpacity="0.12" />
            </filter>
            <linearGradient id="sealed-screen-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fbfbfd" />
              <stop offset="100%" stopColor="#f0f4fa" />
            </linearGradient>
          </defs>

          <ellipse cx="212" cy="296" rx="158" ry="18" fill="#1d1d1f" opacity="0.08" />

          {/* 1. Amplop Kraft Penawaran */}
          <g transform="translate(38, 128) rotate(-8)" filter="url(#sealed-card-shadow-sm)">
            <rect x="0" y="0" width="126" height="86" rx="4" fill="#dcc49c" stroke="#c4a777" strokeWidth="1.2" />
            <path
              d="M2 3 L63 48 L124 3"
              fill="none"
              stroke="#b89866"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <rect x="14" y="54" width="54" height="6" rx="2" fill="#8f7245" opacity="0.55" />
            <rect x="14" y="65" width="38" height="5" rx="2" fill="#8f7245" opacity="0.38" />
            <circle cx="102" cy="64" r="9" fill="#007aff" opacity="0.18" stroke="#0051a8" strokeWidth="1.2" />
            <path
              d="M98 64l3 3 5-6"
              fill="none"
              stroke="#0051a8"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* 2. Map Paket Bukti */}
          <g transform="translate(248, 74) rotate(7)" filter="url(#sealed-card-shadow-sm)">
            <path
              d="M0 10 C0 6 3 4 7 4 H46 L54 14 H120 C124 14 126 17 126 20 V112 C126 116 123 118 119 118 H7 C3 118 0 116 0 112 Z"
              fill="#bccde3"
              stroke="#9eb5d2"
              strokeWidth="1.2"
            />
            <line x1="22" y1="42" x2="104" y2="42" stroke="#007aff" strokeWidth="1.6" strokeDasharray="4 4" />
            <circle cx="24" cy="42" r="4" fill="#007aff" />
            <circle cx="63" cy="42" r="4" fill="#007aff" />
            <circle cx="102" cy="42" r="4" fill="#3b6d11" />
            <rect x="20" y="60" width="66" height="6" rx="2" fill="#1d1d1f" opacity="0.22" />
            <rect x="20" y="72" width="48" height="5" rx="2" fill="#1d1d1f" opacity="0.14" />
            <rect x="20" y="88" width="84" height="14" rx="3" fill="#ffffff" opacity="0.72" />
            <text
              x="27"
              y="98"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fontSize="8"
              fill="#1d1d1f"
              opacity="0.78"
            >
              SHA256 · 8f4a..9c2e
            </text>
          </g>

          {/* 3. Laptop Minimalis di Meja */}
          <g transform="translate(154, 152)" filter="url(#sealed-artifact-shadow)">
            <rect x="18" y="0" width="184" height="114" rx="8" fill="#1d1d1f" />
            <rect x="25" y="7" width="170" height="98" rx="4" fill="url(#sealed-screen-bg)" />
            <circle cx="110" cy="3.5" r="1.5" fill="#6e6e73" />

            <rect x="36" y="18" width="148" height="12" rx="2" fill="#ffffff" stroke="#e5e5ea" strokeWidth="1" />
            <circle cx="44" cy="24" r="2.2" fill="#007aff" />
            <rect x="52" y="22" width="46" height="4" rx="2" fill="#1d1d1f" opacity="0.7" />
            <rect x="148" y="21" width="28" height="6" rx="3" fill="#3b6d11" opacity="0.18" />

            <rect x="36" y="36" width="96" height="58" rx="4" fill="#ffffff" stroke="#d2d2d7" strokeWidth="1" />
            <circle cx="72" cy="65" r="16" fill="#007aff" opacity="0.15" />
            <path d="M68 53 A12 12 0 0 0 68 77 Z" fill="#007aff" />
            <path d="M76 58 A12 12 0 0 1 76 82 Z" fill="#1d1d1f" />
            <circle cx="106" cy="54" r="7" fill="#b3261e" />
            <text
              x="106"
              y="57"
              textAnchor="middle"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
              fontSize="8.5"
              fontWeight="700"
              fill="#ffffff"
            >
              1
            </text>

            <rect x="139" y="36" width="45" height="26" rx="3" fill="#ffffff" stroke="#e5e5ea" strokeWidth="1" />
            <rect x="144" y="42" width="28" height="4" rx="2" fill="#1d1d1f" opacity="0.6" />
            <rect x="144" y="50" width="34" height="3.5" rx="1.5" fill="#6e6e73" opacity="0.45" />
            <rect x="139" y="68" width="45" height="26" rx="3" fill="#0062cc" />
            <rect x="146" y="79" width="31" height="4" rx="2" fill="#ffffff" opacity="0.92" />

            <path
              d="M4 114 H216 L206 126 C204 128 201 129 197 129 H23 C19 129 16 128 14 126 Z"
              fill="#e5e5ea"
              stroke="#d2d2d7"
              strokeWidth="1"
            />
            <rect x="92" y="114" width="36" height="4" rx="2" fill="#c7c7cc" />
          </g>

          {/* 4. Lembar Kontrak A4 Fisik (Dim-Room Paper Rule: tetap putih) */}
          <g transform="translate(56, 44) rotate(-3)" filter="url(#sealed-artifact-shadow)">
            <rect x="0" y="0" width="166" height="214" rx="3" fill="#ffffff" stroke="#d2d2d7" strokeWidth="1.2" />

            <g transform="translate(16, 16)">
              <svg x="0" y="0" width="11" height="18" viewBox="0 0 57 93">
                <path d="M25 0A25 25 0 0 0 25 50Z" fill="#4ad0be" />
                <path d="M32 43A25 25 0 0 1 32 93Z" fill="#1d1d1f" />
              </svg>
              <text
                x="17"
                y="13"
                fontFamily="ui-sans-serif, system-ui, sans-serif"
                fontSize="10.5"
                fontWeight="700"
                fill="#1d1d1f"
                letterSpacing="-0.02em"
              >
                KONTRAK
              </text>
              <text
                x="134"
                y="13"
                textAnchor="end"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
                fontSize="8"
                fill="#6e6e73"
              >
                8 BUTIR
              </text>
            </g>

            <line x1="16" y1="42" x2="150" y2="42" stroke="#e5e5ea" strokeWidth="1" />

            <rect x="16" y="54" width="74" height="6" rx="2" fill="#1d1d1f" opacity="0.82" />
            <rect x="16" y="66" width="128" height="4.5" rx="2" fill="#6e6e73" opacity="0.35" />
            <rect x="16" y="76" width="112" height="4.5" rx="2" fill="#6e6e73" opacity="0.35" />

            <rect x="16" y="92" width="134" height="36" rx="4" fill="#fbfbfd" stroke="#e5e5ea" strokeWidth="1" />
            <text x="24" y="106" fontFamily="ui-sans-serif, system-ui, sans-serif" fontSize="7.5" fontWeight="600" fill="#1d1d1f">
              Milestone 1 · Konsep
            </text>
            <text
              x="142"
              y="106"
              textAnchor="end"
              fontFamily="ui-sans-serif, system-ui, sans-serif"
              fontSize="7.5"
              fontWeight="600"
              fill="#3b6d11"
            >
              50%
            </text>
            <text x="24" y="120" fontFamily="ui-sans-serif, system-ui, sans-serif" fontSize="7.5" fill="#48484d">
              Kuota Putaran revisi: 2×
            </text>

            <g transform="translate(88, 136) rotate(-7)">
              <rect
                x="0"
                y="0"
                width="60"
                height="22"
                rx="3"
                fill="none"
                stroke="#0051a8"
                strokeWidth="1.5"
                strokeDasharray="2 1"
              />
              <text
                x="30"
                y="14"
                textAnchor="middle"
                fontFamily="ui-sans-serif, system-ui, sans-serif"
                fontSize="8"
                fontWeight="700"
                fill="#0051a8"
                letterSpacing="0.08em"
              >
                TERKUNCI
              </text>
            </g>

            <path
              d="M20 184 C26 168, 34 168, 36 180 C38 190, 48 172, 56 178 C62 183, 72 175, 82 179"
              fill="none"
              stroke="#0051a8"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line x1="16" y1="194" x2="88" y2="194" stroke="#d2d2d7" strokeWidth="1" />
            <text x="16" y="203" fontFamily="ui-sans-serif, system-ui, sans-serif" fontSize="7" fill="#6e6e73">
              Disetujui Klien &amp; Freelancer
            </text>
          </g>
        </svg>

        <div className={styles.pillStatusUnlocked} aria-hidden="true">
          <Check size={13} strokeWidth={2.4} className={styles.pillIcon} />
          <span>File asli terbuka · Lunas</span>
        </div>
      </div>

      <div className={styles.visualCaption}>
        <p className={styles.visualTitle}>File asli tetap tersegel sampai lunas</p>
        <p className={styles.visualDesc}>
          Setiap Brief, Kontrak, Paket Revisi, dan Tagihan tercatat rapi dalam satu Paket Bukti.
        </p>
      </div>
    </aside>
  );
}
