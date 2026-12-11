import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAuthPayload, validateAuthFields, type AuthFieldValues } from "./authValidation.ts";

const EMPTY_VALUES: AuthFieldValues = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
};

test("validateAuthFields accepts valid login credentials and ignores register-only fields", () => {
  const errors = validateAuthFields("login", {
    ...EMPTY_VALUES,
    email: "  raka@studio.id ",
    password: "rahasia",
  });
  assert.deepEqual(errors, {});
});

test("validateAuthFields rejects invalid email and missing password on login", () => {
  const errors = validateAuthFields("login", {
    ...EMPTY_VALUES,
    email: "bukan-email",
    password: "",
  });
  assert.equal(errors.email, "Masukkan alamat email yang valid.");
  assert.equal(errors.password, "Password wajib diisi.");
  assert.equal(errors.fullName, undefined);
  assert.equal(errors.phone, undefined);
  assert.equal(errors.confirmPassword, undefined);
});

test("validateAuthFields accepts valid registration input", () => {
  const errors = validateAuthFields("register", {
    fullName: "Raka Pratama",
    email: "raka@studio.id",
    phone: "0812 3456 7890",
    password: "password-aman",
    confirmPassword: "password-aman",
  });
  assert.deepEqual(errors, {});
});

test("validateAuthFields reports errors for short name, short phone, short password, and mismatched confirmation", () => {
  const errors = validateAuthFields("register", {
    fullName: "A",
    email: "raka@studio.id",
    phone: "12345",
    password: "pendek",
    confirmPassword: "beda",
  });
  assert.equal(errors.fullName, "Nama lengkap minimal 2 karakter.");
  assert.equal(errors.email, undefined);
  assert.equal(errors.phone, "Masukkan nomor telepon yang valid (minimal 9 digit).");
  assert.equal(errors.password, "Password minimal 8 karakter.");
  assert.equal(errors.confirmPassword, "Konfirmasi password tidak cocok.");
});

test("validateAuthFields requires confirmPassword when empty on register", () => {
  const errors = validateAuthFields("register", {
    fullName: "Raka Pratama",
    email: "raka@studio.id",
    phone: "081234567890",
    password: "password-aman",
    confirmPassword: "",
  });
  assert.equal(errors.confirmPassword, "Konfirmasi password wajib diisi.");
});

test("buildAuthPayload trims text fields and omits confirmPassword", () => {
  const loginPayload = buildAuthPayload("login", {
    ...EMPTY_VALUES,
    email: " raka@studio.id ",
    password: "secret-123",
  });
  assert.deepEqual(loginPayload, {
    email: "raka@studio.id",
    password: "secret-123",
  });

  const registerPayload = buildAuthPayload("register", {
    fullName: " Raka Pratama ",
    email: " raka@studio.id ",
    phone: " 0812 3456 7890 ",
    password: "secret-123",
    confirmPassword: "secret-123",
  });
  assert.deepEqual(registerPayload, {
    full_name: "Raka Pratama",
    email: "raka@studio.id",
    phone: "0812 3456 7890",
    password: "secret-123",
    password_confirmation: "secret-123",
  });
  assert.equal("confirmPassword" in registerPayload, false);
});
