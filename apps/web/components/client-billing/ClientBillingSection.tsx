"use client";

import { BillingWorkspace } from "./BillingWorkspace";
import { useClientProject } from "./ClientProjectShell";

export function ClientBillingSection() {
  const { token, project, setProject } = useClientProject();
  return <BillingWorkspace token={token} project={project} onProjectUpdate={setProject} />;
}
