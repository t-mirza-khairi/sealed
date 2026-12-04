// Halaman sementara untuk memeriksa kerangka; tampilan akhir dikerjakan tim web.
export const dynamic = "force-dynamic";

type Health = { postgres: string; garage: string };

async function cekHealth(): Promise<Health | null> {
  try {
    // Dipanggil dari server: langsung ke container API di path /api/* yang sama, tanpa rewrite Next.
    const res = await fetch(`${process.env.API_URL ?? "http://localhost:8080"}/api/health`, {
      cache: "no-store",
    });
    return (await res.json()) as Health;
  } catch {
    return null;
  }
}

export default async function Home() {
  const health = await cekHealth();
  return (
    <main className="mx-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">Sealed</h1>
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
