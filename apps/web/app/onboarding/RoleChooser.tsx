"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";
import type { Role } from "@/components/dashboard/types";
import { destinationAfterRoleChoice } from "@/components/onboarding/onboardingModel";
import styles from "./onboarding.module.css";

const CHOICES: { role: Role; title: string; description: string; badge: string }[] = [
  {
    role: "client",
    title: "Saya Klien",
    description: "Memposting Brief dan memilih Penawaran.",
    badge: "Brief & Penawaran",
  },
  {
    role: "freelancer",
    title: "Saya Freelancer",
    description: "Menawar Brief dan mengerjakan proyek.",
    badge: "Kontrak & Milestone",
  },
];

export function RoleChooser() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(role: Role) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const destination = destinationAfterRoleChoice(res.status);
      if (destination) {
        router.push(destination);
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      setError(body?.message ?? "Gagal menyimpan Peran, coba lagi.");
    } catch {
      setError("Server tidak terjangkau.");
    }
    setBusy(false);
  }

  return (
    <main className={styles.root}>
      <div className={styles.bg} aria-hidden="true" />
      <section className={styles.wrap}>
        <div className={styles.head}>
          <Logo className="text-xl text-[#1d1d1f]" />
          <h1 className={styles.title}>
            Pilih{" "}
            <span className={styles.mark}>
              Peran
              <svg className={styles.swash} viewBox="0 0 120 20" preserveAspectRatio="none" fill="none" aria-hidden="true">
                <path d="M3 13c18-6 38-8 58-6s38 4 56-3" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
              </svg>
            </span>{" "}
            kamu
          </h1>
        </div>
        <div className={styles.grid}>
          {CHOICES.map((choice) => (
            <button
              key={choice.role}
              type="button"
              disabled={busy}
              onClick={() => choose(choice.role)}
              className={styles.card}
              data-role={choice.role}
            >
              <div className={styles.cardBody}>
                <span className={styles.pill}>{choice.badge}</span>
                <span className={styles.name}>{choice.title}</span>
                <span className={styles.desc}>{choice.description}</span>
              </div>
              <span className={styles.artBay}>
                <RoleArt role={choice.role} />
              </span>
            </button>
          ))}
        </div>
        <p className={styles.note}>Peran tidak bisa diganti nanti.</p>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </section>
    </main>
  );
}

function Figure({ cx, cy, r = 14, skin, hair, shirt }: { cx: number; cy: number; r?: number; skin: string; hair: string; shirt: string }) {
  const k = r / 14;
  return (
    <g>
      <path
        d={`M${cx - 27 * k} ${cy + 66 * k}C${cx - 27 * k} ${cy + 36 * k} ${cx - 15 * k} ${cy + 22 * k} ${cx} ${cy + 22 * k}C${cx + 15 * k} ${cy + 22 * k} ${cx + 27 * k} ${cy + 36 * k} ${cx + 27 * k} ${cy + 66 * k}Z`}
        fill={shirt}
      />
      <rect x={cx - 5 * k} y={cy + 9 * k} width={10 * k} height={15 * k} rx={3 * k} fill={skin} />
      <circle cx={cx} cy={cy} r={r} fill={skin} />
      <path
        d={`M${cx - r} ${cy + 1 * k}A${r} ${r} 0 0 1 ${cx + r} ${cy + 1 * k}C${cx + 9 * k} ${cy - 7 * k} ${cx - 4 * k} ${cy - 9 * k} ${cx - r} ${cy + 1 * k}Z`}
        fill={hair}
      />
    </g>
  );
}

function Check({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r="6" fill="#11786c" />
      <path d={`M${cx - 3} ${cy}l2 2.2 4-4.4`} stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** Ilustrasi kartu Peran: Klien memilih Penawaran di aplikasi; Freelancer mendesain di layar. */
function RoleArt({ role }: { role: Role }) {
  if (role === "client") {
    return (
      <svg viewBox="0 0 200 140" fill="none" aria-hidden="true">
        <g>
          <rect x="94" y="16" width="92" height="100" rx="8" fill="#ffffff" stroke="#d2d2d7" />
          <rect x="104" y="27" width="42" height="6" rx="3" fill="#1d1d1f" />
          <rect x="104" y="39" width="64" height="4" rx="2" fill="#d2d2d7" />
          {[54, 72, 90].map((y, i) => (
            <g key={y}>
              <rect x="104" y={y} width="72" height="14" rx="4" fill={i === 1 ? "#ffffff" : "#f5f5f7"} stroke={i === 1 ? "#4ad0be" : "none"} strokeWidth="1.5" />
              <circle cx="112" cy={y + 7} r="4" fill="#dcc49c" />
              <rect x="120" y={y + 5} width="30" height="4" rx="2" fill="#d2d2d7" />
              {i === 1 && (
                <g className={styles.pop}>
                  <Check cx={168} cy={y + 7} />
                </g>
              )}
            </g>
          ))}
          <rect x="10" y="116" width="180" height="5" rx="2.5" fill="#dcc49c" />
          <Figure cx={52} cy={50} skin="#e6b48c" hair="#3b2a20" shirt="#c4935c" />
          <path d="M70 82 L98 77" stroke="#c4935c" strokeWidth="8" strokeLinecap="round" />
          <circle cx="100" cy="77" r="4.5" fill="#e6b48c" />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 200 140" fill="none" aria-hidden="true">
      <g>
        <rect x="98" y="16" width="88" height="66" rx="6" fill="#1d1d1f" />
        <rect x="104" y="22" width="76" height="54" rx="2" fill="#ffffff" />
        <circle cx="134" cy="49" r="14" fill="#c4935c" />
        <rect x="140" y="40" width="22" height="22" rx="3" fill="#4ad0be" opacity="0.85" />
        <path className={styles.draw} d="M118 66 C130 54 150 70 166 58" stroke="#0051a8" strokeWidth="1.5" pathLength={1} />
        <rect x="116" y="64" width="4" height="4" fill="#ffffff" stroke="#0051a8" />
        <rect x="164" y="56" width="4" height="4" fill="#ffffff" stroke="#0051a8" />
        <rect x="137" y="82" width="10" height="14" fill="#6e6e73" />
        <rect x="124" y="96" width="36" height="4" rx="2" fill="#6e6e73" />
        <rect x="10" y="116" width="180" height="5" rx="2.5" fill="#bccde3" />
        <rect x="90" y="108" width="46" height="8" rx="2" fill="#6e6e73" />
        <Figure cx={56} cy={50} skin="#c98f63" hair="#1d1d1f" shirt="#0051a8" />
        <path d="M41 50 A15 15 0 0 1 71 50" stroke="#1d1d1f" strokeWidth="3" />
        <rect x="37" y="45" width="7" height="11" rx="3" fill="#1d1d1f" />
        <rect x="68" y="45" width="7" height="11" rx="3" fill="#1d1d1f" />
        <path d="M74 84 L104 106" stroke="#0051a8" strokeWidth="8" strokeLinecap="round" />
        <circle cx="106" cy="107" r="4.5" fill="#c98f63" />
        <path d="M104 110 L118 96" stroke="#1d1d1f" strokeWidth="3" strokeLinecap="round" />
      </g>
    </svg>
  );
}
