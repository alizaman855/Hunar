import { AppShell } from "@/components/layout/app-shell";
import { getWorkspaceContext } from "@/server/auth/guards";

type Props = { children: React.ReactNode; params: Promise<{ ws: string }> };

export default async function WorkspaceLayout({ children, params }: Props) {
  const { ws } = await params;
  const ctx = await getWorkspaceContext(ws);
  return <AppShell ctx={ctx}>{children}</AppShell>;
}
