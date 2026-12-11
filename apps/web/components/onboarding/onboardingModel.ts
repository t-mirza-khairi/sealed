/** Tujuan setelah `POST /api/auth/role`; `null` berarti tetap di onboarding dan tampilkan galat. */
export function destinationAfterRoleChoice(status: number): "/dashboard" | "/login" | null {
  // 409: Peran sudah dipilih (mis. tab lain), cukup lanjut ke dashboard.
  if ((status >= 200 && status < 300) || status === 409) return "/dashboard";
  if (status === 401) return "/login";
  return null;
}
