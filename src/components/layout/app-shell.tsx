import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NotificationsMenu, type NotificationReply } from "@/components/layout/notifications-menu";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { WorkspaceSwitcher, type SwitcherWorkspace } from "@/components/layout/workspace-switcher";
import type { WorkspaceContext } from "@/server/auth/guards";

type Notifications = { replies: NotificationReply[]; total: number; unassigned: number };

export function AppShell({ ctx, notifications, children }: { ctx: WorkspaceContext; notifications: Notifications; children: React.ReactNode }) {
  const isAllView = ctx.workspace === null;
  const switcherWorkspaces: SwitcherWorkspace[] = ctx.workspaces.map(({ slug, name, handle, color }) => ({
    slug,
    name,
    handle,
    color,
  }));

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
        <div className="px-4 pt-5 pb-5">
          <Link href={`/${ctx.slug}/dashboard`} aria-label="Dashboard" className="inline-block rounded-sm">
            <Logo />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto pb-6">
          <SidebarNav slug={ctx.slug} isAllView={isAllView} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background px-3 md:px-6">
          <MobileNav slug={ctx.slug} isAllView={isAllView} />
          <WorkspaceSwitcher workspaces={switcherWorkspaces} currentSlug={ctx.slug} />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <NotificationsMenu {...notifications} slug={ctx.slug} />
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto w-full max-w-[1280px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
