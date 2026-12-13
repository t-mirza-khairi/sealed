export default function DashboardLoading() {
  return (
    <div aria-busy="true" aria-label="Memuat halaman" className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="h-24 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
        <div className="h-24 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
        <div className="h-24 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
        <div className="h-24 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="h-72 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
        <div className="h-56 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
      </div>
    </div>
  );
}
