import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { UserRole, Workspace } from "@prisma/client";
import { auth } from "@/auth";
import { db } from "@/server/db";
import { resolveAccess } from "@/server/auth/access";
import { ALL_WORKSPACES } from "@/lib/workspace";

export type SessionUser = {
  email: string;
  name: string | null;
  image: string | null;
  role: UserRole;
};

/**
 * Use in every Server Component, Server Action and route handler that touches data.
 * Re-checks the allowlist on each request, so removing a team member takes effect
 * immediately (the JWT alone would stay valid until it expires).
 */
export const requireUser = cache(async (): Promise<SessionUser> => {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!email) redirect("/login");

  const role = await resolveAccess(email);
  if (!role) redirect("/login?error=AccessDenied");

  return {
    email,
    name: session?.user?.name ?? null,
    image: session?.user?.image ?? null,
    role,
  };
});

export async function requireOwner(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "OWNER") redirect("/");
  return user;
}

export const listWorkspaces = cache(async () =>
  db.workspace.findMany({
    where: { archived: false },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  }),
);

export type WorkspaceContext = {
  user: SessionUser;
  workspaces: Workspace[];
  /** null when the "All workspaces" view is active */
  workspace: Workspace | null;
  slug: string;
};

/** Resolves the `[ws]` URL segment. Unknown slugs 404; "all" yields workspace = null. */
export const getWorkspaceContext = cache(async (slug: string): Promise<WorkspaceContext> => {
  const user = await requireUser();
  const workspaces = await listWorkspaces();

  if (slug === ALL_WORKSPACES) return { user, workspaces, workspace: null, slug };

  const workspace = workspaces.find((w) => w.slug === slug);
  if (!workspace) notFound();
  return { user, workspaces, workspace, slug };
});

/**
 * For pages and actions that need exactly one workspace (leads, templates, …).
 * In the "All" view it sends the user to the dashboard. Every query on these pages
 * must filter by the returned `workspace.id`.
 */
export async function requireWorkspace(slug: string) {
  const ctx = await getWorkspaceContext(slug);
  if (!ctx.workspace) redirect(`/${ALL_WORKSPACES}/dashboard`);
  return { ...ctx, workspace: ctx.workspace };
}
