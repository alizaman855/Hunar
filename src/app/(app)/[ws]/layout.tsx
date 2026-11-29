import { AppShell } from "@/components/layout/app-shell";
import { getWorkspaceContext } from "@/server/auth/guards";
import { unassignedCount, unreadReplies } from "@/features/inbox/queries";

type Props = { children: React.ReactNode; params: Promise<{ ws: string }> };

export default async function WorkspaceLayout({ children, params }: Props) {
  const { ws } = await params;
  const ctx = await getWorkspaceContext(ws);
  // Replies from every workspace: there's one inbox and one person answering it.
  const [replies, unassigned] = await Promise.all([unreadReplies(ctx.workspaces.map((w) => w.id)), unassignedCount()]);
  return (
    <AppShell ctx={ctx} notifications={{ replies: replies.items, total: replies.total, unassigned }}>
      {children}
    </AppShell>
  );
}
