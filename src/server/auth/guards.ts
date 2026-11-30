import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import type { Workspace } from "@prisma/client";
import { db } from "@/server/db";
import { hasValidSession } from "@/server/auth/session";
import { ADMIN_ACTOR } from "@/lib/session";
import { ALL_WORKSPACES } from "@/lib/workspace";

export type SessionUser = {
  /** Stored as Activity.createdByEmail for actions taken in the app. */
  actor: string;
};

/**
 * Use in every Server Component, Server Action and route handler that touches data.
 * Middleware already blocks unauthenticated requests; this re-checks the signed
 * session cookie so a middleware bypass alone can't expose data.
 */
export const requireUser = cache(async (): Promise<SessionUser> => {
  if (!(await hasValidSession())) redirect("/login");
  return { actor: ADMIN_ACTOR };
});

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
  // In parallel to save a database round trip; if the session is invalid,
  // requireUser redirects and the workspace list is never used.
  const [user, workspaces] = await Promise.all([requireUser(), listWorkspaces()]);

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
