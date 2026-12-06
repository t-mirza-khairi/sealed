// Halaman sementara setelah Masuk: status sesi dan kesehatan layanan, sampai Papan Brief menggantikannya.
import Link from "next/link";
import { cookies } from "next/headers";
import LogoutButton from "../LogoutButton";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

const API = process.env.API_URL ?? "http://localhost:8080";

type Health = { postgres: string; garage: string };
type Me = { email: string; role: "freelancer" | "client" };

const ROLE_LABEL: Record<Me["role"], string> = { freelancer: "Freelancer", client: "Klien" };

// Dipanggil dari server: langsung ke container API di path /api/* yang sama, tanpa rewrite Next.
async function fetchHealth(): Promise<Health | null> {
  try {
    const res = await fetch(`${API}/api/health`, { cache: "no-store" });
    return (await res.json()) as Health;
  } catch {
    return null;
  }
}

async function fetchMe(cookie: string): Promise<Me | null> {
  try {
    const res = await fetch(`${API}/api/auth/me`, { cache: "no-store", headers: { cookie } });
    return res.ok ? ((await res.json()) as Me) : null;
  } catch {
    return null;
  }
}

export default async function Home() {
  const cookie = (await cookies()).toString();
  const [health, me] = await Promise.all([fetchHealth(), fetchMe(cookie)]);
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl"><Logo /></h1>
      {me ? (
        <div className="mt-4 flex items-center justify-between">
          <p data-testid="me">
            {me.email} ({ROLE_LABEL[me.role]})
          </p>
          <LogoutButton />
        </div>
      ) : (
        <p className="mt-4 flex gap-4">
          <Link href="/login" className="underline">Masuk</Link>
          <Link href="/register" className="underline">Daftar</Link>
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
