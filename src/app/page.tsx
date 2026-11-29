import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { listWorkspaces, requireUser } from "@/server/auth/guards";
import { ALL_WORKSPACES, WORKSPACE_COOKIE } from "@/lib/workspace";

/** Sends the user to the last workspace they used (cookie set by the switcher). */
export default async function RootPage() {
  await requireUser();
  const [workspaces, cookieStore] = await Promise.all([listWorkspaces(), cookies()]);
  const last = cookieStore.get(WORKSPACE_COOKIE)?.value;

  const target =
    last === ALL_WORKSPACES || workspaces.some((w) => w.slug === last)
      ? last
      : (workspaces[0]?.slug ?? ALL_WORKSPACES);

  redirect(`/${target}/dashboard`);
}
