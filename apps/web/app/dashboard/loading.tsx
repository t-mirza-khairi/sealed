export default function DashboardLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat dashboard"
      className="min-h-svh bg-[#f5f5f7] pb-12 text-[#1d1d1f] [color-scheme:light] lg:grid lg:grid-cols-[264px_1fr]"
    >
      {/* Header Skeleton Mobile */}
      <div className="border-b border-[#e5e5ea] bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="h-7 w-28 animate-pulse rounded-md bg-[#e5e5ea] motion-reduce:animate-none" />
          <div className="h-10 w-32 animate-pulse rounded-lg bg-[#e5e5ea] motion-reduce:animate-none" />
        </div>
        <div className="mt-3 flex gap-2">
          <div className="h-10 w-24 animate-pulse rounded-lg bg-[#f5f5f7] motion-reduce:animate-none" />
          <div className="h-10 w-28 animate-pulse rounded-lg bg-[#f5f5f7] motion-reduce:animate-none" />
          <div className="h-10 w-28 animate-pulse rounded-lg bg-[#f5f5f7] motion-reduce:animate-none" />
        </div>
      </div>

      {/* Sidebar Skeleton Desktop */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:w-[264px] lg:flex lg:h-svh lg:flex-col lg:justify-between lg:border-r lg:border-[#e5e5ea] lg:bg-white lg:p-5">
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="h-7 w-24 animate-pulse rounded-md bg-[#e5e5ea] motion-reduce:animate-none" />
            <div className="h-6 w-20 animate-pulse rounded-full bg-[#f5f5f7] motion-reduce:animate-none" />
          </div>
          <div className="h-10 w-full animate-pulse rounded-lg bg-[#f5f5f7] motion-reduce:animate-none" />
          <div className="space-y-2">
            <div className="h-11 w-full animate-pulse rounded-lg bg-[#e5e5ea]/70 motion-reduce:animate-none" />
            <div className="h-11 w-full animate-pulse rounded-lg bg-[#f5f5f7] motion-reduce:animate-none" />
            <div className="h-11 w-full animate-pulse rounded-lg bg-[#f5f5f7] motion-reduce:animate-none" />
          </div>
        </div>
        <div className="space-y-3 border-t border-[#e5e5ea] pt-4">
          <div className="h-10 w-full animate-pulse rounded-lg bg-[#f5f5f7] motion-reduce:animate-none" />
          <div className="h-11 w-full animate-pulse rounded-lg bg-[#f5f5f7] motion-reduce:animate-none" />
        </div>
      </aside>

      {/* Main Content Skeleton */}
      <main className="lg:col-start-2 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-[1220px] space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="h-8 w-36 animate-pulse rounded-lg bg-[#e5e5ea] motion-reduce:animate-none" />
              <div className="h-4 w-72 animate-pulse rounded-md bg-[#e5e5ea]/70 motion-reduce:animate-none" />
            </div>
            <div className="hidden h-11 w-40 animate-pulse rounded-lg bg-[#e5e5ea] motion-reduce:animate-none lg:block" />
          </div>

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

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div className="h-96 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
            <div className="space-y-5">
              <div className="h-48 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
              <div className="h-44 animate-pulse rounded-2xl border border-[#e5e5ea] bg-white motion-reduce:animate-none" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
