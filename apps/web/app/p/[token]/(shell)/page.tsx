import { notFound, permanentRedirect, redirect } from "next/navigation";
import { resolveClientTabRedirect } from "@/components/client-billing/billingModel";
import { fetchClientProject } from "./clientProjectServer";

export const dynamic = "force-dynamic";

export default async function ClientProjectIndexPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { token } = await params;
  const { tab } = await searchParams;
  const result = await fetchClientProject(token);

  if (result.kind === "not_found") notFound();
  if (result.kind !== "ok") return null;

  const target = resolveClientTabRedirect(token, result.project, tab);
  if (target.kind === "permanent") {
    permanentRedirect(target.href);
  }
  redirect(target.href);
}
