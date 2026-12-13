import { redirect } from "next/navigation";
import { BriefsBoard } from "@/components/brief/BriefsBoard";
import { fetchDashboardBriefs, getDashboardSession } from "../dashboardServer";
import { parsePositivePageParam } from "@/components/dashboard/dashboardModel";

export const dynamic = "force-dynamic";

export default async function BriefsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; category?: string; city?: string }>;
}) {
  const session = await getDashboardSession();
  if (session.kind === "unauthenticated") redirect("/login");
  if (session.kind === "onboarding") redirect("/onboarding");
  if (session.kind === "error") return null;

  const { page, category, city } = await searchParams;
  const briefPage = parsePositivePageParam(page);
  const briefCategory = category?.trim() || "all";
  const briefCity = city?.trim() || "";

  const briefsResult = await fetchDashboardBriefs(session.cookie, {
    category: briefCategory,
    city: briefCity,
    page: briefPage,
  });

  return (
    <BriefsBoard
      role={session.user.role}
      initialBriefPage={briefsResult.page}
      initialCategory={briefCategory}
      initialCity={briefCity}
      briefsListAvailable={briefsResult.available}
    />
  );
}
