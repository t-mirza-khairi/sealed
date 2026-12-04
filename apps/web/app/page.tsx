// Halaman sementara untuk memeriksa kerangka; tampilan akhir dikerjakan tim web.
import Link from "next/link";
import { cookies } from "next/headers";
import TombolKeluar from "./TombolKeluar";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

type Health = { postgres: string; garage: string };
type Saya = { email: string; peran: string };

// Dipanggil dari server: langsung ke container API di path /api/* yang sama, tanpa rewrite Next.
async function cekHealth(): Promise<Health | null> {
  try {
    const res = await fetch(`${API}/api/health`, { cache: "no-store" });
    return (await res.json()) as Health;
  } catch {
    return null;
  }
}

async function ambilSaya(cookie: string): Promise<Saya | null> {
  try {
    const res = await fetch(`${API}/api/akun/saya`, { cache: "no-store", headers: { cookie } });
    return res.ok ? ((await res.json()) as Saya) : null;
  } catch {
    return null;
  }
}

export default async function Home() {
  const cookie = (await cookies()).toString();
  const [health, saya] = await Promise.all([cekHealth(), ambilSaya(cookie)]);
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Sealed</h1>
      {saya ? (
        <div className="mt-4 flex items-center justify-between">
          <p data-testid="saya">
            {saya.email} ({saya.peran})
          </p>
          <TombolKeluar />
        </div>
      ) : (
        <p className="mt-4 flex gap-4">
          <Link href="/masuk" className="underline">Masuk</Link>
          <Link href="/daftar" className="underline">Daftar</Link>
        </p>
      )}
      {health ? (
        <dl className="mt-4 grid grid-cols-2 gap-2">
          <dt>Postgres</dt>
          <dd data-testid="postgres">{health.postgres}</dd>
          <dt>Garage</dt>
          <dd data-testid="garage">{health.garage}</dd>
        </dl>
      ) : (
        <p className="mt-4">API tidak terjangkau.</p>
      )}
    </main>
  );
}
