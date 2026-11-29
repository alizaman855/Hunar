import {
  Boxes,
  CalendarDays,
  Factory,
  FileText,
  Inbox,
  LayoutDashboard,
  ListOrdered,
  Mail,
  MessageCircle,
  MessageSquareText,
  Package,
  Repeat,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  /** Path after /[ws] */
  href: string;
  icon: LucideIcon;
  /** Hidden in the "All workspaces" view */
  workspaceOnly?: boolean;
};

export type NavGroup = { label?: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Leads", href: "/leads", icon: Users, workspaceOnly: true },
    ],
  },
  {
    label: "Outreach",
    items: [
      { label: "DM tasks", href: "/outreach/dm-tasks", icon: MessageCircle },
      { label: "Email log", href: "/outreach/emails", icon: Mail },
      { label: "Unassigned inbox", href: "/outreach/unassigned", icon: Inbox },
      { label: "Sequences", href: "/outreach/sequences", icon: Repeat, workspaceOnly: true },
      { label: "Templates", href: "/outreach/templates", icon: FileText, workspaceOnly: true },
      { label: "DM templates", href: "/outreach/dm-templates", icon: MessageSquareText, workspaceOnly: true },
    ],
  },
  {
    label: "Sales",
    items: [
      { label: "Quotes", href: "/quotes", icon: ListOrdered, workspaceOnly: true },
      { label: "Samples", href: "/samples", icon: Package, workspaceOnly: true },
      { label: "Orders", href: "/orders", icon: Boxes, workspaceOnly: true },
      { label: "Suppliers", href: "/suppliers", icon: Factory },
    ],
  },
  {
    label: "Marketing",
    items: [{ label: "Content", href: "/content", icon: CalendarDays, workspaceOnly: true }],
  },
  {
    items: [{ label: "Settings", href: "/settings", icon: Settings }],
  },
];

/** Every section reachable from the nav, for the placeholder route. */
export const NAV_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);
