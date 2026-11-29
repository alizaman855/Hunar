/** Shared (client + server) workspace routing helpers. */

export const ALL_WORKSPACES = "all";
export const WORKSPACE_COOKIE = "hunar_ws";

/** Sections that only make sense inside a single workspace. */
export const WORKSPACE_ONLY_SECTIONS = new Set(["leads", "outreach", "quotes", "samples", "orders", "content"]);

/**
 * Builds the URL for switching to `targetSlug` while keeping the user on the same
 * section when possible: /thehunar-pk/leads/abc → /hunarinstruments/leads.
 * Deep links (record ids) aren't carried over because they belong to the old workspace.
 */
export function switchWorkspacePath(pathname: string, targetSlug: string): string {
  const [section = "dashboard", ...rest] = pathname.split("/").filter(Boolean).slice(1);
  const crossWorkspace = section === "outreach" && ALL_VIEW_OUTREACH.has(rest[0] ?? "");
  if (targetSlug === ALL_WORKSPACES && WORKSPACE_ONLY_SECTIONS.has(section) && !crossWorkspace) {
    return `/${ALL_WORKSPACES}/dashboard`;
  }
  const staticRest: string[] = [];
  for (const segment of rest) {
    if (!STATIC_SUBPATHS.has(segment)) break;
    staticRest.push(segment);
  }
  return `/${[targetSlug, section, ...staticRest].join("/")}`;
}

/** Outreach pages that also work in the "All workspaces" view. */
const ALL_VIEW_OUTREACH = new Set(["emails", "unassigned", "dm-tasks"]);

/** Sub-routes that exist in every workspace (as opposed to record ids). */
const STATIC_SUBPATHS = new Set([
  "board",
  "import",
  "templates",
  "sequences",
  "emails",
  "unassigned",
  "dm-tasks",
  "dm-templates",
  "general",
  "workspaces",
  "email",
]);
