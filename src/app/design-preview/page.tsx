import type { Metadata } from "next";
import type { LucideIcon } from "lucide-react";
import {
  ArrowUpRight,
  CircleCheck,
  Columns3,
  Download,
  Ellipsis,
  FileText,
  Image,
  Inbox,
  LayoutDashboard,
  ListFilter,
  Mail,
  Menu,
  MessageSquare,
  Package,
  Plus,
  Search,
  Send,
  Settings,
  ShoppingBag,
  Truck,
  Users,
  X,
} from "lucide-react";

/* Specimen sheet for the "Sialkot workshop ledger" design system. Fonts come from the root layout. */

export const metadata: Metadata = { title: "Design preview" };

type Theme = "dark" | "light";

/* ─── Data ─────────────────────────────────────────────────────────────── */

const PALETTE: Record<Theme, { name: string; token: string; hex: string; note: string }[]> = {
  dark: [
    { name: "Background", token: "--background", hex: "#141210", note: "Page" },
    { name: "Surface", token: "--surface", hex: "#1C1A17", note: "Cards, tables" },
    { name: "Raised", token: "--raised", hex: "#24211D", note: "Hover, popovers" },
    { name: "Border", token: "--border", hex: "#33302B", note: "1px hairlines" },
    { name: "Text", token: "--foreground", hex: "#EDE6DA", note: "Body, labels" },
    { name: "Muted", token: "--muted-foreground", hex: "#A39A8B", note: "Secondary text" },
    { name: "Subtle", token: "--subtle", hex: "#7A7266", note: "Placeholders" },
    { name: "Gold", token: "--gold", hex: "#B8975A", note: "Primary, active, focus" },
    { name: "Leather", token: "--leather", hex: "#7A4E2D", note: "Selected, avatars" },
    { name: "Sidebar", token: "--sidebar", hex: "#100E0C", note: "Nav rail" },
  ],
  light: [
    { name: "Background", token: "--background", hex: "#F6F1E8", note: "Page" },
    { name: "Surface", token: "--surface", hex: "#FFFDF8", note: "Cards, tables" },
    { name: "Raised", token: "--raised", hex: "#FFFFFF", note: "Hover, popovers" },
    { name: "Border", token: "--border", hex: "#E3DACB", note: "1px hairlines" },
    { name: "Text", token: "--foreground", hex: "#1C1A17", note: "Body, labels" },
    { name: "Muted", token: "--muted-foreground", hex: "#6B6358", note: "Secondary text" },
    { name: "Subtle", token: "--subtle", hex: "#8C8376", note: "Placeholders" },
    { name: "Gold text", token: "--gold", hex: "#8A6D35", note: "Links, key numbers" },
    { name: "Gold fill", token: "--gold-fill", hex: "#B8975A", note: "Primary buttons" },
    { name: "Leather", token: "--leather", hex: "#7A4E2D", note: "Selected, avatars" },
  ],
};

const STATUSES = [
  { key: "not-contacted", label: "Not contacted", dot: "bg-status-not-contacted", hex: "#8C857A" },
  { key: "messaged", label: "Messaged", dot: "bg-status-messaged", hex: "#5B7A99" },
  { key: "replied", label: "Replied", dot: "bg-status-replied", hex: "#C8963E" },
  { key: "quoted", label: "Quoted", dot: "bg-status-quoted", hex: "#B5683C" },
  { key: "sample-sent", label: "Sample sent", dot: "bg-status-sample-sent", hex: "#4E8A84" },
  { key: "order", label: "Order", dot: "bg-status-order", hex: "#5E8C4A" },
  { key: "lost", label: "Lost", dot: "bg-status-lost", hex: "#A14A3B" },
] as const;
type StatusKey = (typeof STATUSES)[number]["key"];

const LEADS: { name: string; company: string; type: string; country: string; status: StatusKey; touch: string; value: string }[] = [
  { name: "Daniel Okafor", company: "Iron Republic Gym", type: "Gym", country: "UK", status: "quoted", touch: "2d ago", value: "4,850" },
  { name: "Sofia Marchetti", company: "Pugno Fightwear", type: "Brand", country: "IT", status: "sample-sent", touch: "Today", value: "12,400" },
  { name: "Ryan Callahan", company: "Callahan Barber Supply", type: "Distributor", country: "US", status: "replied", touch: "5h ago", value: "2,100" },
  { name: "Lena Hoffmann", company: "Lederwerk Berlin", type: "Shop", country: "DE", status: "messaged", touch: "1d ago", value: "—" },
  { name: "Omar Haddad", company: "Desert Combat Club", type: "Gym", country: "AE", status: "order", touch: "3d ago", value: "18,960" },
];

const NAV: { label: string; icon: LucideIcon; active?: boolean }[] = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Leads", icon: Users, active: true },
  { label: "Board", icon: Columns3 },
  { label: "DM tasks", icon: MessageSquare },
  { label: "Emails", icon: Mail },
  { label: "Quotes", icon: FileText },
  { label: "Samples", icon: Package },
  { label: "Orders", icon: ShoppingBag },
  { label: "Suppliers", icon: Truck },
  { label: "Content", icon: Image },
  { label: "Settings", icon: Settings },
];

/* ─── Primitives (Step 2 turns these into src/components/ui) ───────────── */

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function Icon({ icon: I, className = "" }: { icon: LucideIcon; className?: string }) {
  return <I size={16} strokeWidth={1.5} aria-hidden className={`shrink-0 text-muted-foreground ${className}`} />;
}

const btnBase = `inline-flex h-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-medium transition-colors md:h-9 ${focus} disabled:pointer-events-none disabled:opacity-50`;
const BTN = {
  primary: `${btnBase} bg-gold-fill text-primary-foreground hover:bg-gold-fill/90`,
  secondary: `${btnBase} border border-border bg-surface text-foreground hover:bg-raised`,
  ghost: `${btnBase} px-3 text-foreground hover:bg-raised`,
  danger: `${btnBase} bg-danger text-danger-foreground hover:bg-danger/90`,
};

function StatusBadge({ status }: { status: StatusKey }) {
  const s = STATUSES.find((x) => x.key === status)!;
  return (
    <span className="inline-flex items-center gap-2 text-[13px] whitespace-nowrap text-foreground">
      <span aria-hidden className={`size-2 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

function Avatar({ name }: { name: string }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-leather text-[11px] font-medium text-sidebar-foreground">
      {initials}
    </span>
  );
}

function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="ledger-label block">
      {children}
    </label>
  );
}

function Specimen({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="ledger-label">{title}</h3>
      {children}
    </section>
  );
}

const card = "rounded-card border border-border bg-surface";

/* ─── Specimens ────────────────────────────────────────────────────────── */

function Palette({ theme }: { theme: Theme }) {
  return (
    <div className="flex flex-col gap-4">
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {PALETTE[theme].map((c) => (
          <li key={c.token} className={`${card} overflow-hidden`}>
            <div className="h-10 border-b border-border" style={{ backgroundColor: c.hex }} />
            <div className="px-2 py-2">
              <div className="text-[13px] font-medium">{c.name}</div>
              <div className="font-mono text-[11px] text-muted-foreground tabular-nums">{c.hex}</div>
              <div className="mt-1 text-[11px] text-subtle">{c.note}</div>
            </div>
          </li>
        ))}
      </ul>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STATUSES.map((s) => (
          <li key={s.key} className={`${card} flex items-center justify-between gap-2 px-3 py-2`}>
            <StatusBadge status={s.key} />
            <span className="font-mono text-[11px] text-muted-foreground">{s.hex}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TypeScale() {
  const rows: { role: string; spec: string; sample: React.ReactNode }[] = [
    { role: "Page title", spec: "Fraunces 600 · 28/36 (24 mobile)", sample: <span className="ledger-page-title">Leads</span> },
    { role: "Section title", spec: "Fraunces 600 · 18/24", sample: <span className="ledger-section-title">Follow-ups due today</span> },
    { role: "KPI figure", spec: "Fraunces 500 · 32/36 · tabular", sample: <span className="ledger-figure text-gold">$38,310</span> },
    { role: "Body / UI", spec: "Plex Sans 400 · 14/20", sample: <span className="text-sm">Quote Q-2026-041 emailed to Sofia with 3 line items.</span> },
    { role: "Emphasis", spec: "Plex Sans 500–600 · 14/20", sample: <span className="text-sm font-semibold">Iron Republic Gym</span> },
    { role: "Data", spec: "Plex Sans 400 · 13/20 · tabular", sample: <span className="text-[13px] tabular-nums">1,240 pcs · $18,960.00 · PKR 2,184,500</span> },
    { role: "Small label", spec: "Plex Sans 500 · 11/16 · caps · 0.08em", sample: <span className="ledger-label">Last touch</span> },
  ];
  return (
    <div className={`${card} divide-y divide-border`}>
      {rows.map((r) => (
        <div key={r.role} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
          <div className="w-40 shrink-0">
            <div className="text-[13px] font-medium">{r.role}</div>
            <div className="text-[11px] text-muted-foreground">{r.spec}</div>
          </div>
          <div className="min-w-0">{r.sample}</div>
        </div>
      ))}
    </div>
  );
}

function Buttons() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className={BTN.primary}>
        <Plus size={16} strokeWidth={1.5} aria-hidden /> New quote
      </button>
      <button className={BTN.secondary}>
        <Icon icon={Download} /> Export
      </button>
      <button className={BTN.ghost}>Cancel</button>
      <button className={BTN.danger}>Mark lost</button>
      <button className={BTN.primary} disabled>
        Disabled
      </button>
      <button className={`${BTN.secondary} w-11 px-0 md:w-9`} aria-label="More actions">
        <Icon icon={Ellipsis} />
      </button>
    </div>
  );
}

function Inputs({ theme }: { theme: Theme }) {
  const id = (s: string) => `${theme}-${s}`;
  const field = `h-11 w-full rounded-control border border-input bg-background px-3 text-sm text-foreground placeholder:text-subtle md:h-9 ${focus}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <Label htmlFor={id("company")}>Company</Label>
        <input id={id("company")} className={field} placeholder="e.g. Iron Republic Gym" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={id("search")}>Search</Label>
        <div className="relative">
          <Icon icon={Search} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
          <input id={id("search")} className={`${field} pl-9`} placeholder="Name, handle, email" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={id("price")}>Unit price (USD)</Label>
        <input id={id("price")} className={`${field} text-right tabular-nums`} defaultValue="14.50" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={id("email")}>Email</Label>
        <input id={id("email")} className={`${field} border-danger`} defaultValue="sofia@pugno" aria-invalid />
        <p className="text-[12px] text-danger">Enter a full email address.</p>
      </div>
      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor={id("note")}>Note</Label>
        <textarea
          id={id("note")}
          rows={2}
          className={`w-full rounded-control border border-input bg-background px-3 py-2 text-sm placeholder:text-subtle ${focus}`}
          placeholder="What did they ask for?"
        />
      </div>
    </div>
  );
}

function Toolbar() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[180px] flex-1">
        <Icon icon={Search} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
        <input
          aria-label="Search leads"
          placeholder="Search leads"
          className={`h-11 w-full rounded-control border border-input bg-background pr-3 pl-9 text-sm placeholder:text-subtle md:h-9 ${focus}`}
        />
      </div>
      <button className={BTN.secondary}>
        <Icon icon={ListFilter} /> Status
      </button>
      <button className={BTN.secondary}>
        <Icon icon={ListFilter} /> Type
      </button>
    </div>
  );
}

function LeadsTable() {
  return (
    <div className="flex flex-col gap-3">
      <Toolbar />
      <div className={`${card} max-h-[260px] overflow-auto`}>
        <table className="w-full min-w-[720px] border-collapse text-[13px] tabular-nums">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="h-10 border-b border-border text-left">
              <th className="ledger-label px-3 font-medium">Name</th>
              <th className="ledger-label px-3 font-medium">Company</th>
              <th className="ledger-label px-3 font-medium">Status</th>
              <th className="ledger-label px-3 font-medium">Country</th>
              <th className="ledger-label px-3 font-medium">Last touch</th>
              <th className="ledger-label px-3 text-right font-medium">Value (USD)</th>
            </tr>
          </thead>
          <tbody>
            {LEADS.map((l, i) => (
              <tr
                key={l.name}
                aria-selected={i === 1}
                className={`h-10 border-b border-border last:border-b-0 hover:bg-raised ${i === 1 ? "bg-leather/15 hover:bg-leather/20" : ""}`}
              >
                <td className="px-3">
                  <div className="flex items-center gap-2">
                    <Avatar name={l.name} />
                    <a href="#" className={`font-medium whitespace-nowrap hover:underline ${focus} rounded-sm`}>
                      {l.name}
                    </a>
                  </div>
                </td>
                <td className="px-3 whitespace-nowrap">
                  {l.company} <span className="text-muted-foreground">· {l.type}</span>
                </td>
                <td className="px-3">
                  <StatusBadge status={l.status} />
                </td>
                <td className="px-3 text-muted-foreground">{l.country}</td>
                <td className="px-3 whitespace-nowrap text-muted-foreground">{l.touch}</td>
                <td className="px-3 text-right">{l.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted-foreground">
        Row 2 shows the selected state (leather tint). Hover any row for the raised color. Narrow the window: the table scrolls inside its box.
      </p>
    </div>
  );
}

function KanbanCard() {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="w-full max-w-[300px] rounded-card border border-border bg-background/60 p-2">
        <div className="flex items-center justify-between px-1 pb-2">
          <span className="ledger-label">Quoted</span>
          <span className="text-[12px] text-muted-foreground tabular-nums">4 · $21,300</span>
        </div>
        <article className={`${card} flex flex-col gap-3 p-3 hover:bg-raised`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">Iron Republic Gym</div>
              <div className="truncate text-[12px] text-muted-foreground">Daniel Okafor · Gym · UK</div>
            </div>
            <Avatar name="Daniel Okafor" />
          </div>
          <div className="flex items-center justify-between text-[12px]">
            <StatusBadge status="quoted" />
            <span className="font-medium tabular-nums">$4,850</span>
          </div>
          <div className="flex items-center justify-between border-t border-border pt-2 text-[12px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Icon icon={FileText} /> Q-2026-041
            </span>
            <span>Follow up Thu</span>
          </div>
        </article>
      </div>
    </div>
  );
}

function StatusBadges() {
  return (
    <div className={`${card} flex flex-wrap gap-x-6 gap-y-3 px-4 py-3`}>
      {STATUSES.map((s) => (
        <StatusBadge key={s.key} status={s.key} />
      ))}
    </div>
  );
}

function PageHeader() {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
      <div className="min-w-0">
        <h1 className="ledger-page-title">Leads</h1>
        <p className="mt-1 text-sm text-muted-foreground">Every buyer across the three pages, newest touch first.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={BTN.secondary}>
          <Icon icon={Download} /> Import
        </button>
        <button className={BTN.primary}>
          <Plus size={16} strokeWidth={1.5} aria-hidden /> Add lead
        </button>
      </div>
    </div>
  );
}

function LeadHeader() {
  return (
    <div className={`${card} flex flex-col gap-4 p-4`}>
      <nav aria-label="Breadcrumb" className="ledger-label">
        <a href="#" className={`hover:text-foreground ${focus} rounded-sm`}>
          Leads
        </a>{" "}
        / Pugno Fightwear
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-leather font-display text-base text-sidebar-foreground">
            SM
          </span>
          <div className="min-w-0">
            <h1 className="ledger-page-title">Sofia Marchetti</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
              <span className="text-foreground">Pugno Fightwear</span>
              <span>Brand · Milan, IT</span>
              <span>@pugno.fightwear</span>
              <StatusBadge status="sample-sent" />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={BTN.secondary}>
            <Icon icon={MessageSquare} /> Log DM
          </button>
          <button className={BTN.primary}>
            <Send size={16} strokeWidth={1.5} aria-hidden /> Send quote
          </button>
          <button className={`${BTN.ghost} w-11 px-0 md:w-9`} aria-label="More actions">
            <Icon icon={Ellipsis} />
          </button>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-4">
        {[
          ["Quoted", "$12,400"],
          ["Sample", "Shipped 26 Nov"],
          ["Next step", "Call Thu 3pm"],
          ["Workspace", "thehunar.pk"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="ledger-label">{k}</dt>
            <dd className="mt-1 text-sm tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function SidebarNav() {
  return (
    <nav aria-label="Main" className="w-[232px] shrink-0 rounded-card border border-border bg-sidebar py-4 text-sidebar-foreground">
      <div className="px-4 pb-4">
        <div className="font-display text-xl font-semibold tracking-[0.12em]">HUNAR</div>
        <div className="mt-2 h-px w-8 bg-sidebar-primary" />
      </div>
      <ul className="flex flex-col">
        {NAV.map((n) => (
          <li key={n.label}>
            <a
              href="#"
              aria-current={n.active ? "page" : undefined}
              className={`relative flex h-9 items-center gap-3 px-4 text-sm ${focus} -outline-offset-2 ${
                n.active
                  ? "text-sidebar-primary before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:bg-sidebar-primary"
                  : "text-sidebar-muted hover:text-sidebar-foreground"
              }`}
            >
              <n.icon size={16} strokeWidth={1.5} aria-hidden className="shrink-0" />
              {n.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function MobileNav() {
  return (
    <div className="w-full max-w-[375px] overflow-hidden rounded-card border border-border bg-background">
      <div className="flex h-12 items-center justify-between border-b border-border bg-sidebar px-3 text-sidebar-foreground">
        <span className="font-display text-base font-semibold tracking-[0.12em]">HUNAR</span>
        <button aria-label="Close menu" className={`inline-flex size-11 items-center justify-center rounded-control ${focus}`}>
          <X size={18} strokeWidth={1.5} aria-hidden className="text-sidebar-muted" />
        </button>
      </div>
      <div className="h-16 px-4 pt-3 text-[13px] text-subtle">Page content (dimmed behind the sheet)</div>
      <div className="rounded-t-card border-t border-border bg-sidebar px-2 pt-2 pb-3 text-sidebar-foreground">
        <div aria-hidden className="mx-auto mb-2 h-1 w-10 rounded-full bg-sidebar-muted/40" />
        <ul className="grid grid-cols-2">
          {NAV.slice(0, 8).map((n) => (
            <li key={n.label}>
              <a
                href="#"
                className={`relative flex h-11 items-center gap-3 px-3 text-sm ${focus} -outline-offset-2 ${
                  n.active
                    ? "text-sidebar-primary before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-sidebar-primary"
                    : "text-sidebar-muted"
                }`}
              >
                <n.icon size={18} strokeWidth={1.5} aria-hidden />
                {n.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex h-12 items-center justify-between border-t border-border px-3 text-[12px] text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <Menu size={18} strokeWidth={1.5} aria-hidden /> Menu button opens the sheet
        </span>
      </div>
    </div>
  );
}

function KpiCard() {
  const bars: [number, number][] = [
    [40, 22],
    [55, 30],
    [38, 26],
    [70, 41],
    [62, 35],
    [84, 48],
  ];
  return (
    <div className={`${card} flex max-w-[320px] flex-col gap-3 p-4`}>
      <div className="flex items-center justify-between">
        <span className="ledger-label">Orders this month</span>
        <Icon icon={ShoppingBag} />
      </div>
      <div className="ledger-figure text-gold">$38,310</div>
      <div className="flex items-center gap-1 text-[12px] text-muted-foreground">
        <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden className="text-status-order" />
        <span className="text-foreground tabular-nums">+18%</span> vs October · profit $9,420
      </div>
      <div aria-hidden className="flex h-12 items-end gap-2 border-t border-border pt-2">
        {bars.map(([a, b], i) => (
          <div key={i} className="flex flex-1 items-end gap-0.5">
            <div className="flex-1 rounded-[2px] bg-gold-fill" style={{ height: `${a * 0.45}px` }} />
            <div className="flex-1 rounded-[2px] bg-leather" style={{ height: `${b * 0.45}px` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-4 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-[2px] bg-gold-fill" /> Revenue
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 rounded-[2px] bg-leather" /> Profit
        </span>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className={`${card} flex flex-col items-center gap-3 px-6 py-10 text-center`}>
      <span className="inline-flex size-10 items-center justify-center rounded-full border border-border">
        <Inbox size={18} strokeWidth={1.5} aria-hidden className="text-muted-foreground" />
      </span>
      <div>
        <h3 className="ledger-section-title">No samples out</h3>
        <p className="mt-1 max-w-[320px] text-sm text-muted-foreground">
          When you ship a sample to a lead it shows here with its tracking number and follow-up date.
        </p>
      </div>
      <button className={BTN.secondary}>
        <Plus size={16} strokeWidth={1.5} aria-hidden className="text-muted-foreground" /> Log a sample
      </button>
    </div>
  );
}

function Toast() {
  return (
    <div role="status" className="flex w-full max-w-[360px] items-start gap-3 rounded-card border border-border bg-raised p-3">
      <CircleCheck size={16} strokeWidth={1.5} aria-hidden className="mt-0.5 shrink-0 text-status-order" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Quote Q-2026-041 sent</div>
        <div className="text-[13px] text-muted-foreground">Emailed to sofia@pugno.it with the PDF attached.</div>
      </div>
      <button aria-label="Dismiss" className={`-m-1 inline-flex size-7 items-center justify-center rounded-control hover:bg-surface ${focus}`}>
        <X size={14} strokeWidth={1.5} aria-hidden className="text-muted-foreground" />
      </button>
    </div>
  );
}

/* ─── Theme panel ──────────────────────────────────────────────────────── */

function ThemePanel({ theme }: { theme: Theme }) {
  return (
    <div className={`ledger-${theme} min-w-0 font-ui`}>
      <div className="flex flex-col gap-8 p-4 md:p-6">
        <div className="flex items-baseline justify-between border-b border-border pb-3">
          <h2 className="ledger-section-title">{theme === "dark" ? "Dark (default)" : "Light"}</h2>
          <span className="ledger-label">Theme</span>
        </div>
        <Specimen title="Color palette">
          <Palette theme={theme} />
        </Specimen>
        <Specimen title="Typography scale">
          <TypeScale />
        </Specimen>
        <Specimen title="Page header">
          <PageHeader />
        </Specimen>
        <Specimen title="Buttons · 36px desktop, 44px mobile">
          <Buttons />
        </Specimen>
        <Specimen title="Inputs · tab through to see the focus ring">
          <Inputs theme={theme} />
        </Specimen>
        <Specimen title="Leads table · 40px rows, sticky header">
          <LeadsTable />
        </Specimen>
        <Specimen title="Status badges">
          <StatusBadges />
        </Specimen>
        <Specimen title="Kanban card">
          <KanbanCard />
        </Specimen>
        <Specimen title="Lead detail header">
          <LeadHeader />
        </Specimen>
        <Specimen title="Sidebar nav · desktop and 375px drawer">
          <div className="flex flex-wrap items-start gap-4">
            <SidebarNav />
            <MobileNav />
          </div>
        </Specimen>
        <Specimen title="KPI card">
          <KpiCard />
        </Specimen>
        <Specimen title="Empty state">
          <EmptyState />
        </Specimen>
        <Specimen title="Toast">
          <Toast />
        </Specimen>
      </div>
    </div>
  );
}

export default function DesignPreviewPage() {
  return (
    <div className="ledger-dark min-h-dvh font-ui">
      <header className="mx-auto flex max-w-[2600px] flex-wrap items-end justify-between gap-4 border-b border-border px-4 py-6 md:px-6">
        <div>
          <div className="font-display text-xl font-semibold tracking-[0.12em]">HUNAR</div>
          <div className="mt-2 h-px w-8 bg-gold-fill" />
          <h1 className="ledger-page-title mt-4">Sialkot workshop ledger</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Design system reference. Dark and light side by side.
          </p>
        </div>
        <p className="max-w-[420px] text-[12px] text-muted-foreground">
          Borders not shadows · radius 6 / 8 · Fraunces + IBM Plex Sans · gold only on primary actions, the active nav item, focus and key
          figures.
        </p>
      </header>
      <div className="mx-auto grid max-w-[2600px] xl:grid-cols-2 xl:divide-x xl:divide-border">
        <ThemePanel theme="dark" />
        <ThemePanel theme="light" />
      </div>
    </div>
  );
}
