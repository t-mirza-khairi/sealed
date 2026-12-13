import { redirect } from "next/navigation";
import { FreelancerProfileWorkspace } from "@/components/profile/FreelancerProfileWorkspace";
import { fetchOwnProfile, getDashboardSession } from "../dashboardServer";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const session = await getDashboardSession();
  if (session.kind === "unauthenticated") redirect("/login");
  if (session.kind === "onboarding") redirect("/onboarding");
  if (session.kind === "error") return null;

  if (session.user.role !== "freelancer") {
    redirect("/dashboard");
  }

  const profile = await fetchOwnProfile(session.cookie);

  return (
    <FreelancerProfileWorkspace
      user={session.user}
      initialProfile={profile}
      profileEditAvailable={profile !== null}
    />
  );
}
