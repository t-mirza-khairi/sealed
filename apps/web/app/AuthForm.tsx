"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Phone, User } from "lucide-react";
import { Logo } from "@/components/Logo";
import { notifyAuthChanged } from "@/components/demo/demoApi";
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

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_cancelled: "Masuk dengan Google dibatalkan.",
  google_not_configured: "Login Google belum dikonfigurasi di server ini.",
  google_failed: "Gagal masuk dengan Google. Coba lagi atau gunakan email dan password.",
};

function GoogleBadgeIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z"
        fill="#4285F4"
      />
      <path
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z"
        fill="#34A853"
      />
      <path
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09Z"
        fill="#FBBC05"
      />
      <path
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
        fill="#EA4335"
      />
    </svg>
  );
}

function MailBadgeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M3.5 4.75A1.75 1.75 0 0 0 1.75 6.5v7A1.75 1.75 0 0 0 3.5 15.25h13a1.75 1.75 0 0 0 1.75-1.75v-7a1.75 1.75 0 0 0-1.75-1.75h-13Zm.63 2.02a.65.65 0 0 0-.76 1.06l5.95 4.25a1.18 1.18 0 0 0 1.36 0l5.95-4.25a.65.65 0 1 0-.76-1.06L10 10.97 4.13 6.77Z"
        fill="currentColor"
      />
    </svg>
  );
}

function LockBadgeIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10 2.5A3.75 3.75 0 0 0 6.25 6.25V8.5H5.5A1.75 1.75 0 0 0 3.75 10.25v5.5c0 .966.784 1.75 1.75 1.75h9a1.75 1.75 0 0 0 1.75-1.75v-5.5A1.75 1.75 0 0 0 14.5 8.5h-.75V6.25A3.75 3.75 0 0 0 10 2.5Zm2.25 6V6.25a2.25 2.25 0 0 0-4.5 0V8.5h4.5ZM10 11.75a1.15 1.15 0 0 1 .65 2.098v1.152a.65.65 0 1 1-1.3 0v-1.152A1.15 1.15 0 0 1 10 11.75Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * Form autentikasi bersama untuk `/login` dan `/register`.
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

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    if (code && OAUTH_ERROR_MESSAGES[code]) {
      setFormError(OAUTH_ERROR_MESSAGES[code]);
    }
  }, []);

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
        const user = (await res.json().catch(() => null)) as { role?: string | null } | null;
        notifyAuthChanged();
        router.push(user?.role ? "/dashboard" : "/onboarding");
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

  function handleGoogleClick() {
    if (busy) return;
    setFieldErrors({});
    setFormError(null);
    window.location.assign(`/api/auth/google?mode=${activeMode}`);
  }

  return (
    <div className={styles.authRoot} data-mode={activeMode}>
      <main className={styles.authFrame} aria-label="Autentikasi Sealed">
        <div className={styles.frameBody}>
          <div className={styles.formColumn}>
            <section className={styles.formPane} aria-labelledby="auth-heading">
              <div className={styles.formContainer}>
                <Link href="/" className={styles.formBrand} aria-label="Kembali ke beranda Sealed">
                  <Logo />
                </Link>

                <div className={styles.formIntro}>
                  <h1 id="auth-heading" className={styles.authTitle}>
                    <span className={styles.titleDesktop}>
                      {isRegister ? "Mulai kesepakatan pertamamu" : "Selamat datang kembali"}
                    </span>
                    <span className={styles.titleMobile}>
                      {isRegister ? "Daftar akun" : "Masuk ke akun Anda"}
                    </span>
                  </h1>
                  <div className={styles.subtitleStack}>
                    <p
                      className={`${styles.authSubtitle} ${!isRegister ? styles.swapItemActive : styles.swapItemHiddenLeft}`}
                      aria-hidden={isRegister}
                    >
                      Masuk untuk memantau Kontrak, Milestone, dan Tagihan{"\u00a0"}proyekmu.
                    </p>
                    <p
                      className={`${styles.authSubtitle} ${isRegister ? styles.swapItemActive : styles.swapItemHiddenRight}`}
                      aria-hidden={!isRegister}
                    >
                      Buat akun untuk menjaga kesepakatan dari Brief sampai lunas.
                    </p>
                  </div>
                </div>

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
                  <form onSubmit={handleSubmit} className={styles.authForm} noValidate>
                    <div
                      className={`${styles.collapsibleField} ${isRegister ? styles.collapsibleFieldOpen : ""}`}
                      aria-hidden={!isRegister}
                      inert={!isRegister}
                    >
                      <div className={styles.collapsibleInner}>
                        <div className={styles.collapsibleBody}>
                          <div className={styles.fieldGroup}>
                            <label htmlFor="fullname-input" className={styles.fieldLabel}>
                              Nama lengkap
                            </label>
                            <div
                              className={`${styles.inputShell} ${isRegister && fieldErrors.fullName ? styles.inputShellError : ""}`}
                            >
                              <span className={styles.inputIconBadge} aria-hidden="true">
                                <User size={15} strokeWidth={2.1} />
                              </span>
                              <input
                                ref={fullNameRef}
                                id="fullname-input"
                                name="fullName"
                                type="text"
                                required={isRegister}
                                disabled={!isRegister}
                                autoComplete="name"
                                placeholder="Nama lengkapmu"
                                value={values.fullName}
                                onChange={(e) => updateField("fullName", e.target.value)}
                                aria-invalid={isRegister && fieldErrors.fullName ? true : undefined}
                                aria-describedby={isRegister && fieldErrors.fullName ? "fullname-error" : undefined}
                                className={styles.inputControl}
                              />
                            </div>
                            {isRegister && fieldErrors.fullName && (
                              <p id="fullname-error" className={styles.fieldError} role="alert">
                                {fieldErrors.fullName}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className={styles.fieldGroup}>
                      <label htmlFor="email-input" className={styles.fieldLabel}>
                        Email
                      </label>
                      <div className={`${styles.inputShell} ${fieldErrors.email ? styles.inputShellError : ""}`}>
                        <span className={styles.inputIconBadge} aria-hidden="true">
                          <MailBadgeIcon />
                        </span>
                        <input
                          ref={emailRef}
                          id="email-input"
                          name="email"
                          type="email"
                          required
                          autoComplete="email"
                          inputMode="email"
                          placeholder="nama@email.com"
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

                    <div
                      className={`${styles.collapsibleField} ${isRegister ? styles.collapsibleFieldOpen : ""}`}
                      aria-hidden={!isRegister}
                      inert={!isRegister}
                    >
                      <div className={styles.collapsibleInner}>
                        <div className={styles.collapsibleBody}>
                          <div className={styles.fieldGroup}>
                            <label htmlFor="phone-input" className={styles.fieldLabel}>
                              Nomor telepon
                            </label>
                            <div
                              className={`${styles.inputShell} ${isRegister && fieldErrors.phone ? styles.inputShellError : ""}`}
                            >
                              <span className={styles.inputIconBadge} aria-hidden="true">
                                <Phone size={15} strokeWidth={2.1} />
                              </span>
                              <input
                                ref={phoneRef}
                                id="phone-input"
                                name="phone"
                                type="tel"
                                required={isRegister}
                                disabled={!isRegister}
                                autoComplete="tel"
                                inputMode="tel"
                                placeholder="0812 3456 7890"
                                value={values.phone}
                                onChange={(e) => updateField("phone", e.target.value)}
                                aria-invalid={isRegister && fieldErrors.phone ? true : undefined}
                                aria-describedby={isRegister && fieldErrors.phone ? "phone-error" : undefined}
                                className={styles.inputControl}
                              />
                            </div>
                            {isRegister && fieldErrors.phone && (
                              <p id="phone-error" className={styles.fieldError} role="alert">
                                {fieldErrors.phone}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className={styles.fieldGroup}>
                      <div className={styles.labelRow}>
                        <label htmlFor="password-input" className={styles.fieldLabel}>
                          Password
                        </label>
                        <span
                          className={`${styles.fieldHint} ${isRegister ? styles.fieldHintVisible : ""}`}
                          aria-hidden={!isRegister}
                        >
                          Minimal 8 karakter
                        </span>
                      </div>
                      <div className={`${styles.inputShell} ${fieldErrors.password ? styles.inputShellError : ""}`}>
                        <span className={styles.inputIconBadge} aria-hidden="true">
                          <LockBadgeIcon />
                        </span>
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

                    <div
                      className={`${styles.collapsibleField} ${isRegister ? styles.collapsibleFieldOpen : ""}`}
                      aria-hidden={!isRegister}
                      inert={!isRegister}
                    >
                      <div className={styles.collapsibleInner}>
                        <div className={styles.collapsibleBody}>
                          <div className={styles.fieldGroup}>
                            <label htmlFor="confirm-password-input" className={styles.fieldLabel}>
                              Konfirmasi password
                            </label>
                            <div
                              className={`${styles.inputShell} ${isRegister && fieldErrors.confirmPassword ? styles.inputShellError : ""}`}
                            >
                              <span className={styles.inputIconBadge} aria-hidden="true">
                                <LockBadgeIcon />
                              </span>
                              <input
                                ref={confirmPasswordRef}
                                id="confirm-password-input"
                                name="confirmPassword"
                                type={showConfirmPassword ? "text" : "password"}
                                required={isRegister}
                                disabled={!isRegister}
                                autoComplete="new-password"
                                placeholder="Ulangi password"
                                value={values.confirmPassword}
                                onChange={(e) => updateField("confirmPassword", e.target.value)}
                                aria-invalid={isRegister && fieldErrors.confirmPassword ? true : undefined}
                                aria-describedby={isRegister && fieldErrors.confirmPassword ? "confirm-password-error" : undefined}
                                className={styles.inputControl}
                              />
                              <button
                                type="button"
                                disabled={!isRegister}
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
                            {isRegister && fieldErrors.confirmPassword && (
                              <p id="confirm-password-error" className={styles.fieldError} role="alert">
                                {fieldErrors.confirmPassword}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {formError && (
                      <div className={styles.formAlert} role="alert">
                        {formError}
                      </div>
                    )}

                    <div className={styles.actionStack}>
                      <button type="submit" disabled={busy} className={styles.btnPrimary}>
                        <span className={styles.btnLabelStack}>
                          <span
                            className={!isRegister ? styles.swapItemActive : styles.swapItemHiddenLeft}
                            aria-hidden={isRegister}
                          >
                            {busy && !isRegister ? "Memproses..." : "Masuk"}
                          </span>
                          <span
                            className={isRegister ? styles.swapItemActive : styles.swapItemHiddenRight}
                            aria-hidden={!isRegister}
                          >
                            {busy && isRegister ? "Mendaftarkan..." : "Daftar sekarang"}
                          </span>
                        </span>
                      </button>
                    </div>

                    <div className={styles.authDivider} role="separator" aria-label="atau">
                      <span>atau</span>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGoogleClick}
                      className={styles.btnGoogle}
                    >
                      <GoogleBadgeIcon />
                      <span className={styles.btnLabelStack}>
                        <span
                          className={!isRegister ? styles.swapItemActive : styles.swapItemHiddenLeft}
                          aria-hidden={isRegister}
                        >
                          Masuk dengan Google
                        </span>
                        <span
                          className={isRegister ? styles.swapItemActive : styles.swapItemHiddenRight}
                          aria-hidden={!isRegister}
                        >
                          Daftar dengan Google
                        </span>
                      </span>
                    </button>
                  </form>

                  <p className={styles.mobileModeSwitch}>
                    <span>{isRegister ? "Sudah memiliki akun?" : "Belum memiliki akun?"}</span>
                    <button
                      type="button"
                      disabled={busy}
                      className={styles.mobileModeSwitchBtn}
                      onClick={() => switchMode(isRegister ? "login" : "register")}
                    >
                      {isRegister ? "Masuk" : "Daftar"}
                    </button>
                  </p>

                  <p className={styles.contextNote}>
                    <span className={styles.contextNoteStack}>
                      <span
                        className={!isRegister ? styles.swapItemActive : styles.swapItemHiddenLeft}
                        aria-hidden={isRegister}
                        inert={isRegister}
                      >
                        Klien tanpa akun tetap dapat meninjau Kontrak dan Milestone lewat link proyek dari Freelancer.
                      </span>
                      <span
                        className={isRegister ? styles.swapItemActive : styles.swapItemHiddenRight}
                        aria-hidden={!isRegister}
                        inert={!isRegister}
                      >
                        Dengan mendaftar, kamu menyetujui{" "}
                        <Link
                          href="/privacy"
                          className={styles.contextNoteLink}
                          tabIndex={isRegister ? undefined : -1}
                        >
                          kebijakan privasi
                        </Link>{" "}
                        Sealed.
                      </span>
                    </span>
                  </p>
                </div>
              </div>
            </section>
          </div>

          <SealedDeskArtwork />
        </div>
      </main>
    </div>
  );
}
