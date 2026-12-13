/** Apakah rute saat ini menampilkan bottom taskbar navigasi pada viewport mobile (< lg). */
export function hasMobileBottomTaskbar(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  if (
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/projects" ||
    pathname === "/briefs" ||
    pathname === "/profile"
  ) {
    return true;
  }
  return pathname.startsWith("/p/") && !pathname.endsWith("/evidence");
}
