"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useInView, type Variants } from "motion/react";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { Logo } from "../Logo";

const EASE = [0.16, 1, 0.3, 1] as const;

const FOOTER_CONTAINER_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.04,
    },
  },
};

const FOOTER_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.48,
      ease: EASE,
    },
  },
};

export const FOOTER_SECTION_LINKS = [
  { label: "Cerita 11 tahap", href: "#cerita" },
  { label: "Masalah proyek", href: "#masalah" },
  { label: "Cara kerja", href: "#cara-kerja" },
  { label: "Fitur unggulan", href: "#fitur" },
] as const;

export const FOOTER_APP_LINKS = [
  { label: "Daftar akun", href: "/register" },
  { label: "Masuk", href: "/login" },
  { label: "Kebijakan privasi", href: "/privacy" },
] as const;

export const FOOTER_COPY = {
  summary:
    "Menjaga kesepakatan Freelancer dan Klien dari Brief sampai lunas — lengkap dengan catatan Putaran, Tagihan, Pembayaran, dan Paket Bukti.",
  releaseRule: "File asli terbuka otomatis setelah Milestone final disetujui dan seluruh Tagihan lunas.",
  clientNote: "Klien tidak perlu membuat akun — cukup buka link proyek yang dikirim Freelancer.",
  colophon: "Kesepakatan tercatat, penyerahan pasti.",
  backToTop: "Kembali ke atas",
} as const;

export default function LandingFooter({
  reduceMotion,
}: {
  reduceMotion: boolean | null;
}) {
  const isReduced = reduceMotion === true;
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef, { once: true, amount: "some" });
  const [atBottom, setAtBottom] = useState(false);

  useEffect(() => {
    const checkBottom = () => {
      const reached =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 80;
      if (reached) setAtBottom(true);
    };
    checkBottom();
    window.addEventListener("scroll", checkBottom, { passive: true });
    window.addEventListener("resize", checkBottom);
    return () => {
      window.removeEventListener("scroll", checkBottom);
      window.removeEventListener("resize", checkBottom);
    };
  }, []);

  return (
    <footer className="relative border-t border-[#e3e3e8] bg-[#fafaf8] text-[var(--hero-ink)]">
      <motion.div
        ref={containerRef}
        variants={FOOTER_CONTAINER_VARIANTS}
        initial={isReduced ? false : "hidden"}
        animate={isReduced || inView || atBottom ? "visible" : "hidden"}
        className="mx-auto max-w-[1120px] px-6 py-7 md:px-10 md:py-7 lg:px-12"
      >
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
          {/* Kolom identitas + ringkasan editorial muncul satu per satu. */}
          <div className="md:col-span-5">
            <motion.div variants={FOOTER_ITEM_VARIANTS} className="flex items-center gap-3">
              <Logo className="text-xl text-[var(--hero-ink)]" />
              <span aria-hidden className="h-3.5 w-px bg-[#d6d6dc]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#11786c]">
                Brief sampai lunas
              </span>
            </motion.div>

            <motion.p
              variants={FOOTER_ITEM_VARIANTS}
              className="mt-4 max-w-[40ch] text-balance text-sm leading-[1.68] text-[#525257]"
            >
              {FOOTER_COPY.summary}
            </motion.p>

            <motion.p
              variants={FOOTER_ITEM_VARIANTS}
              className="mt-5 max-w-[42ch] border-l-2 border-[#158477]/50 pl-3 text-xs leading-relaxed text-[#636369]"
            >
              {FOOTER_COPY.releaseRule}
            </motion.p>
          </div>

          {/* Navigasi bagian di halaman landing muncul satu per satu. */}
          <nav aria-label="Bagian halaman" className="md:col-span-3 md:pl-4">
            <motion.p
              variants={FOOTER_ITEM_VARIANTS}
              className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#737378]"
            >
              Halaman
            </motion.p>
            <ul className="mt-4 space-y-2.5">
              {FOOTER_SECTION_LINKS.map((item) => (
                <motion.li key={item.href} variants={FOOTER_ITEM_VARIANTS}>
                  <a
                    href={item.href}
                    className="inline-flex items-center text-sm text-[#48484d] transition-colors duration-150 hover:text-[#11786c] focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hero-ink)]"
                  >
                    {item.label}
                  </a>
                </motion.li>
              ))}
            </ul>
          </nav>

          {/* Akses akun & dokumen nyata + catatan Klien muncul satu per satu. */}
          <div className="md:col-span-4">
            <motion.p
              variants={FOOTER_ITEM_VARIANTS}
              className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#737378]"
            >
              Akses &amp; dokumen
            </motion.p>
            <ul className="mt-4 space-y-2.5">
              {FOOTER_APP_LINKS.map((item) => (
                <motion.li key={item.href} variants={FOOTER_ITEM_VARIANTS}>
                  <Link
                    href={item.href}
                    className="group inline-flex items-center gap-1 text-sm font-medium text-[var(--hero-ink)] transition-colors duration-150 hover:text-[#11786c] focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hero-ink)]"
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight
                      size={13}
                      aria-hidden
                      className="text-[#8a8a90] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#11786c]"
                    />
                  </Link>
                </motion.li>
              ))}
            </ul>

            <motion.p
              variants={FOOTER_ITEM_VARIANTS}
              className="mt-5 rounded-xl border border-[#e6e5e0] bg-[#f4f4f1] px-3.5 py-2.5 text-xs leading-relaxed text-[#5c5c61]"
            >
              {FOOTER_COPY.clientNote}
            </motion.p>
          </div>
        </div>

        {/* Kolofon bawah + tombol kembali ke atas. */}
        <motion.div
          variants={FOOTER_ITEM_VARIANTS}
          className="mt-8 flex flex-col gap-3 border-t border-[#e8e7e2] pt-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-xs text-[#6e6e73]">
            <span className="tabular-nums">&copy; 2026 Sealed</span>
            <span aria-hidden className="mx-2 text-[#c8c8ce]">
              &middot;
            </span>
            <span>{FOOTER_COPY.colophon}</span>
          </p>

          <a
            href="#cerita"
            className="group inline-flex w-fit items-center gap-1.5 rounded-full border border-[#dfdfe4] bg-white px-3.5 py-1.5 text-xs font-medium text-[#48484d] transition-[border-color,color,transform] duration-150 hover:-translate-y-0.5 hover:border-[#c9c9d0] hover:text-[var(--hero-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hero-ink)]"
          >
            <span>{FOOTER_COPY.backToTop}</span>
            <ArrowUp
              size={13}
              aria-hidden
              className="text-[#11786c] transition-transform duration-150 group-hover:-translate-y-0.5"
            />
          </a>
        </motion.div>
      </motion.div>
    </footer>
  );
}
