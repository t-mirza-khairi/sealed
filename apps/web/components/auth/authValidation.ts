export type AuthMode = "login" | "register";

export type AuthFieldValues = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
};

export type AuthFieldErrors = Partial<Record<keyof AuthFieldValues, string>>;

export type AuthPayload =
  | { email: string; password: string }
  | {
      full_name: string;
      email: string;
      phone: string;
      password: string;
      password_confirmation: string;
    };

/**
 * Validasi masukan form Masuk dan Daftar sebelum dikirim ke API.
 * Aturan diselaraskan dengan validator `apps/api/src/auth/handlers.rs`.
 */
export function validateAuthFields(mode: AuthMode, values: AuthFieldValues): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const email = values.email.trim();
  const password = values.password;

  if (mode === "register") {
    const fullName = values.fullName.trim();
    const nameLen = [...fullName].length;
    if (nameLen < 2) {
      errors.fullName = "Nama lengkap minimal 2 karakter.";
    } else if (nameLen > 120) {
      errors.fullName = "Nama lengkap terlalu panjang.";
    }
  }

  if (!email || !email.includes("@") || email.length > 254) {
    errors.email = "Masukkan alamat email yang valid.";
  }

  if (mode === "register") {
    const phone = values.phone.trim();
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 9 || phone.length > 30) {
      errors.phone = "Masukkan nomor telepon yang valid (minimal 9 digit).";
    }
  }

  if (!password) {
    errors.password = "Password wajib diisi.";
  } else if (mode === "register" && [...password].length < 8) {
    errors.password = "Password minimal 8 karakter.";
  }

  if (mode === "register") {
    if (!values.confirmPassword) {
      errors.confirmPassword = "Konfirmasi password wajib diisi.";
    } else if (values.confirmPassword !== password) {
      errors.confirmPassword = "Konfirmasi password tidak cocok.";
    }
  }

  return errors;
}

/**
 * Menyusun payload JSON bersih untuk `/api/auth/login` atau `/api/auth/register`.
 * Field `confirmPassword` tidak pernah dikirim ke server.
 */
export function buildAuthPayload(mode: AuthMode, values: AuthFieldValues): AuthPayload {
  const email = values.email.trim();
  if (mode === "login") {
    return { email, password: values.password };
  }
  return {
    full_name: values.fullName.trim(),
    email,
    phone: values.phone.trim(),
    password: values.password,
    password_confirmation: values.confirmPassword,
  };
}
