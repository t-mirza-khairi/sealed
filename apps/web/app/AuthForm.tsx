"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Logo } from "@/components/Logo";
import { SealedDeskArtwork } from "@/components/auth/SealedDeskArtwork";
import {
  type AuthFieldErrors,
  type AuthFieldValues,
  type AuthMode,
  buildAuthPayload,
  validateAuthFields,
} from "@/components/auth/authValidation";
import styles from "@/components/auth/auth-form.module.css";

const INITIAL_VALUES: AuthFieldValues = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
};

/**
 * Form autentikasi bersama untuk `/login` dan `/register` (Figma Make v9).
 * Cookie sesi `HttpOnly` dipasang oleh API lewat rewrite `/api/*`.
 */
export default function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [activeMode, setActiveMode] = useState<AuthMode>(mode);
  const [values, setValues] = useState<AuthFieldValues>(INITIAL_VALUES);
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const tabLoginRef = useRef<HTMLButtonElement>(null);
  const tabRegisterRef = useRef<HTMLButtonElement>(null);
  const fullNameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  const isRegister = activeMode === "register";

  function switchMode(nextMode: AuthMode) {
    if (nextMode === activeMode || busy) return;
    setActiveMode(nextMode);
    setFieldErrors({});
    setFormError(null);
    if (typeof window !== "undefined") {
      const targetPath = nextMode === "register" ? "/register" : "/login";
      window.history.replaceState(null, "", targetPath);
      document.title = nextMode === "register" ? "Daftar — Sealed" : "Masuk — Sealed";
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const nextMode: AuthMode = activeMode === "login" ? "register" : "login";
    switchMode(nextMode);
    (nextMode === "login" ? tabLoginRef.current : tabRegisterRef.current)?.focus();
  }

  function updateField(field: keyof AuthFieldValues, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (formError) {
      setFormError(null);
    }
  }

  function focusFirstInvalid(errors: AuthFieldErrors) {
    const order: Array<[keyof AuthFieldValues, React.RefObject<HTMLInputElement | null>]> = [
      ["fullName", fullNameRef],
      ["email", emailRef],
      ["phone", phoneRef],
      ["password", passwordRef],
      ["confirmPassword", confirmPasswordRef],
    ];
    for (const [key, ref] of order) {
      if (errors[key]) {
        ref.current?.focus();
        return;
      }
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;

    const errors = validateAuthFields(activeMode, values);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError(null);
      focusFirstInvalid(errors);
      return;
    }

    setBusy(true);
    setFieldErrors({});
    setFormError(null);

    try {
      const res = await fetch(`/api/auth/${activeMode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildAuthPayload(activeMode, values)),
      });
      if (res.ok) {
        router.push("/dashboard");
        router.refresh();
        return;
      }
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      setFormError(body?.message ?? "Gagal, coba lagi.");
    } catch {
      setFormError("Server tidak terjangkau.");
    }
    setBusy(false);
  }

  return (
    <div className={styles.authRoot}>
      <div className={styles.deskBackdrop} aria-hidden="true">
        <div className={styles.deskNoise} />
        <div className={styles.deskKeyLight} />
        <div className={`${styles.deskArc} ${styles.deskArcTl}`} />
        <div className={`${styles.deskArc} ${styles.deskArcBr}`} />
      </div>

      <div className={styles.pageShell}>
        <main className={styles.authFrame} aria-label="Autentikasi Sealed">
          <div className={styles.frameBody}>
            <section className={styles.formPane} aria-labelledby="auth-heading">
              <div className={styles.formContainer}>
                <Link href="/" className={styles.brandLogoLink} aria-label="Sealed — Beranda">
                  <Logo />
                </Link>

                <div
                  className={styles.authTabs}
                  role="tablist"
                  aria-label="Mode autentikasi"
                  data-active-mode={activeMode}
                >
                  <span className={styles.authTabsIndicator} aria-hidden="true" />
                  <button
                    ref={tabLoginRef}
                    type="button"
                    role="tab"
                    id="tab-login"
                    className={`${styles.authTab} ${!isRegister ? styles.authTabActive : ""}`}
                    aria-selected={!isRegister}
                    aria-controls="auth-panel"
                    onClick={() => switchMode("login")}
                    onKeyDown={handleTabKeyDown}
                  >
                    Masuk
                  </button>
                  <button
                    ref={tabRegisterRef}
                    type="button"
                    role="tab"
                    id="tab-register"
                    className={`${styles.authTab} ${isRegister ? styles.authTabActive : ""}`}
                    aria-selected={isRegister}
                    aria-controls="auth-panel"
                    onClick={() => switchMode("register")}
                    onKeyDown={handleTabKeyDown}
                  >
                    Daftar
                  </button>
                </div>

                <div id="auth-panel" role="tabpanel" aria-labelledby={isRegister ? "tab-register" : "tab-login"}>
                  <div className={styles.formIntro}>
                    <h1 id="auth-heading" className="sr-only">
                      {isRegister ? "Daftar akun Sealed" : "Masuk ke Sealed"}
                    </h1>
                    <p className={styles.authSubtitle}>
                      {isRegister
                        ? "Buat akun untuk menjaga kesepakatan dari Brief sampai lunas."
                        : "Masuk untuk memantau Kontrak, Milestone, dan Tagihan proyekmu."}
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className={styles.authForm} noValidate>
                    {isRegister && (
                      <div className={styles.fieldGroup}>
                        <label htmlFor="fullname-input" className={styles.fieldLabel}>
                          Nama lengkap
                        </label>
                        <div className={`${styles.inputShell} ${fieldErrors.fullName ? styles.inputShellError : ""}`}>
                          <input
                            ref={fullNameRef}
                            id="fullname-input"
                            name="fullName"
                            type="text"
                            required
                            autoComplete="name"
                            placeholder="Raka Pratama"
                            value={values.fullName}
                            onChange={(e) => updateField("fullName", e.target.value)}
                            aria-invalid={fieldErrors.fullName ? true : undefined}
                            aria-describedby={fieldErrors.fullName ? "fullname-error" : undefined}
                            className={styles.inputControl}
                          />
                        </div>
                        {fieldErrors.fullName && (
                          <p id="fullname-error" className={styles.fieldError} role="alert">
                            {fieldErrors.fullName}
                          </p>
                        )}
                      </div>
                    )}

                    <div className={styles.fieldGroup}>
                      <label htmlFor="email-input" className={styles.fieldLabel}>
                        Email
                      </label>
                      <div className={`${styles.inputShell} ${fieldErrors.email ? styles.inputShellError : ""}`}>
                        <input
                          ref={emailRef}
                          id="email-input"
                          name="email"
                          type="email"
                          required
                          autoComplete="email"
                          inputMode="email"
                          placeholder="email@gmail.com"
                          value={values.email}
                          onChange={(e) => updateField("email", e.target.value)}
                          aria-invalid={fieldErrors.email ? true : undefined}
                          aria-describedby={fieldErrors.email ? "email-error" : undefined}
                          className={styles.inputControl}
                        />
                      </div>
                      {fieldErrors.email && (
                        <p id="email-error" className={styles.fieldError} role="alert">
                          {fieldErrors.email}
                        </p>
                      )}
                    </div>

                    {isRegister && (
                      <div className={styles.fieldGroup}>
                        <label htmlFor="phone-input" className={styles.fieldLabel}>
                          Nomor telepon
                        </label>
                        <div className={`${styles.inputShell} ${fieldErrors.phone ? styles.inputShellError : ""}`}>
                          <input
                            ref={phoneRef}
                            id="phone-input"
                            name="phone"
                            type="tel"
                            required
                            autoComplete="tel"
                            inputMode="tel"
                            placeholder="0812 3456 7890"
                            value={values.phone}
                            onChange={(e) => updateField("phone", e.target.value)}
                            aria-invalid={fieldErrors.phone ? true : undefined}
                            aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
                            className={styles.inputControl}
                          />
                        </div>
                        {fieldErrors.phone && (
                          <p id="phone-error" className={styles.fieldError} role="alert">
                            {fieldErrors.phone}
                          </p>
                        )}
                      </div>
                    )}

                    <div className={styles.fieldGroup}>
                      <div className={styles.labelRow}>
                        <label htmlFor="password-input" className={styles.fieldLabel}>
                          Password
                        </label>
                        {isRegister && <span className={styles.fieldHint}>Minimal 8 karakter</span>}
                      </div>
                      <div className={`${styles.inputShell} ${fieldErrors.password ? styles.inputShellError : ""}`}>
                        <input
                          ref={passwordRef}
                          id="password-input"
                          name="password"
                          type={showPassword ? "text" : "password"}
                          required
                          autoComplete={isRegister ? "new-password" : "current-password"}
                          placeholder={isRegister ? "Minimal 8 karakter" : "Masukkan password"}
                          value={values.password}
                          onChange={(e) => updateField("password", e.target.value)}
                          aria-invalid={fieldErrors.password ? true : undefined}
                          aria-describedby={fieldErrors.password ? "password-error" : undefined}
                          className={styles.inputControl}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className={styles.passwordToggle}
                          aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                          aria-pressed={showPassword}
                        >
                          {showPassword ? <EyeOff size={18} strokeWidth={1.8} aria-hidden /> : <Eye size={18} strokeWidth={1.8} aria-hidden />}
                        </button>
                      </div>
                      {fieldErrors.password && (
                        <p id="password-error" className={styles.fieldError} role="alert">
                          {fieldErrors.password}
                        </p>
                      )}
                    </div>

                    {isRegister && (
                      <div className={styles.fieldGroup}>
                        <label htmlFor="confirm-password-input" className={styles.fieldLabel}>
                          Konfirmasi password
                        </label>
                        <div className={`${styles.inputShell} ${fieldErrors.confirmPassword ? styles.inputShellError : ""}`}>
                          <input
                            ref={confirmPasswordRef}
                            id="confirm-password-input"
                            name="confirmPassword"
                            type={showConfirmPassword ? "text" : "password"}
                            required
                            autoComplete="new-password"
                            placeholder="Ulangi password"
                            value={values.confirmPassword}
                            onChange={(e) => updateField("confirmPassword", e.target.value)}
                            aria-invalid={fieldErrors.confirmPassword ? true : undefined}
                            aria-describedby={fieldErrors.confirmPassword ? "confirm-password-error" : undefined}
                            className={styles.inputControl}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            className={styles.passwordToggle}
                            aria-label={
                              showConfirmPassword
                                ? "Sembunyikan konfirmasi password"
                                : "Tampilkan konfirmasi password"
                            }
                            aria-pressed={showConfirmPassword}
                          >
                            {showConfirmPassword ? (
                              <EyeOff size={18} strokeWidth={1.8} aria-hidden />
                            ) : (
                              <Eye size={18} strokeWidth={1.8} aria-hidden />
                            )}
                          </button>
                        </div>
                        {fieldErrors.confirmPassword && (
                          <p id="confirm-password-error" className={styles.fieldError} role="alert">
                            {fieldErrors.confirmPassword}
                          </p>
                        )}
                      </div>
                    )}

                    {formError && (
                      <div className={styles.formAlert} role="alert">
                        {formError}
                      </div>
                    )}

                    <div className={styles.actionStack}>
                      <button type="submit" disabled={busy} className={styles.btnPrimary}>
                        {busy ? (isRegister ? "Mendaftarkan..." : "Memproses...") : isRegister ? "Daftar" : "Masuk"}
                      </button>
                      <p className={styles.switchPrompt}>
                        {isRegister ? "Sudah punya akun?" : "Belum punya akun?"}{" "}
                        <button
                          type="button"
                          onClick={() => switchMode(isRegister ? "login" : "register")}
                          className={styles.textLink}
                        >
                          {isRegister ? "Masuk" : "Daftar"}
                        </button>
                      </p>
                    </div>
                  </form>

                  <p className={styles.contextNote}>
                    {isRegister ? (
                      <>
                        Dengan mendaftar, kamu menyetujui{" "}
                        <Link href="/privacy" className={styles.contextNoteLink}>
                          kebijakan privasi
                        </Link>{" "}
                        Sealed.
                      </>
                    ) : (
                      "Klien tanpa akun tetap dapat meninjau Kontrak dan Milestone lewat link proyek dari Freelancer."
                    )}
                  </p>
                </div>
              </div>
            </section>

            <SealedDeskArtwork />
          </div>
        </main>
      </div>
    </div>
  );
}
