import { permanentRedirect } from "next/navigation";
import { resolveLegacyDashboardRedirect } from "@/components/dashboard/dashboardModel";
import { OverviewPageView } from "./OverviewPageView";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string }>;
}) {
  const { tab, page } = await searchParams;
  const legacyTarget = resolveLegacyDashboardRedirect({ tab, page });
  if (legacyTarget) {
    permanentRedirect(legacyTarget);
  }

  return <OverviewPageView referenceDateIso={new Date().toISOString()} />;
}
