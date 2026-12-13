import {
  Ban,
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Plus,
  Search,
  Settings,
  Users,
  type LandingIcon,
} from "./icons";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";

import { Logo } from "./logo";

/* Illustrative product previews built from sample data. Nothing here is live. */

const PROJECTS = [
  { name: "Website Redesign", note: "Refresh the marketing site", due: "Dec 18", tasks: 6, done: 3 },
  { name: "Mobile App Launch", note: "Ship the first public release", due: "Dec 22", tasks: 5, done: 1 },
  { name: "API Integration", note: "Connect billing and analytics", due: "Jan 09", tasks: 4, done: 3 },
] as const;

const MEMBERS = [
  { name: "Aarav Mehta", initials: "AM", role: "Admin", dept: "Engineering", open: 2 },
  { name: "Priya Nair", initials: "PN", role: "Team Lead", dept: "Design", open: 4 },
  { name: "Daniel Kim", initials: "DK", role: "Employee", dept: "Engineering", open: 3 },
  { name: "Sara Lopez", initials: "SL", role: "Employee", dept: "Operations", open: 1 },
] as const;

const STATUSES = [
  { label: "TODO", value: 5 },
  { label: "IN PROGRESS", value: 4 },
  { label: "IN REVIEW", value: 2 },
  { label: "DONE", value: 7 },
] as const;

export function BrowserFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-card text-left shadow-float",
        className,
      )}
    >
      <div className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="ml-3 hidden rounded-md bg-card px-3 py-0.5 text-[10px] text-muted-foreground sm:block">
          orbitly · sample workspace
        </span>
      </div>
      {children}
    </div>
  );
}

export function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[9px] font-bold text-accent-foreground",
        className,
      )}
    >
      {initials}
    </span>
  );
}

export function StatusBadge({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-success/10 px-2 py-0.5 text-[9px] font-bold tracking-wide text-success">
      {children}
    </span>
  );
}

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-border bg-card p-3.5", className)}>{children}</div>
  );
}

function PanelTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <p className="text-xs font-semibold text-foreground">{title}</p>
      {hint ? <p className="text-[10px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function CountTile({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-panel px-2.5 py-2">
      <span className="text-[9px] font-medium tracking-wide text-muted-foreground">{label}</span>
      <span className="text-sm font-bold text-foreground">{value}</span>
    </div>
  );
}

function Bar({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("block h-1.5 overflow-hidden rounded-full bg-secondary", className)}>
      <span className="block h-full rounded-full bg-primary" style={{ width: `${value}%` }} />
    </span>
  );
}

const SIDEBAR: { label: string; icon: LandingIcon }[] = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "My Tasks", icon: ListChecks },
  { label: "Projects", icon: FolderKanban },
  { label: "Team", icon: Users },
  { label: "Departments", icon: Building2 },
  { label: "Reports", icon: BarChart3 },
  { label: "My Settings", icon: Settings },
];

function Sidebar({ active }: { active: string }) {
  return (
    <aside className="hidden w-44 shrink-0 flex-col gap-4 bg-navy p-3.5 text-navy-foreground md:flex">
      <Logo className="px-1.5 pt-1 text-sm" />
      <div className="flex items-center justify-between rounded-lg bg-navy-soft px-2.5 py-2">
        <div className="min-w-0">
          <p className="text-[9px] text-navy-muted">Organization</p>
          <p className="truncate text-[11px] font-semibold">Northstar Labs</p>
        </div>
        <ChevronsUpDown className="size-3 text-navy-muted" />
      </div>
      <ul className="space-y-0.5">
        {SIDEBAR.map(({ label, icon: Icon }) => (
          <li
            key={label}
            className={cn(
              "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium text-navy-muted",
              label === active && "bg-primary text-primary-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {label}
          </li>
        ))}
      </ul>
    </aside>
  );
}

function TopBar({ page }: { page: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5">
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        Workspace <ChevronRight className="size-3" />
        <span className="font-medium text-foreground">{page}</span>
      </p>
      <div className="flex items-center gap-2">
        <span className="hidden w-40 items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[10px] text-muted-foreground sm:flex">
          <Search className="size-3" /> Search tasks...
        </span>
        <span className="flex size-7 items-center justify-center rounded-lg bg-panel text-muted-foreground">
          <Bell className="size-3.5" />
        </span>
        <Avatar initials="LS" className="size-7" />
      </div>
    </div>
  );
}

function AppShell({ page, children }: { page: string; children: ReactNode }) {
  return (
    <div className="flex">
      <Sidebar active={page} />
      <div className="@container min-w-0 flex-1 bg-panel">
        <TopBar page={page} />
        <div className="space-y-3 p-3.5 sm:p-4">{children}</div>
      </div>
    </div>
  );
}

function PrimaryChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-[10px] font-semibold text-primary-foreground">
      <Plus className="size-3" />
      {children}
    </span>
  );
}

const METRICS: { label: string; value: string; icon: LandingIcon; tone: string }[] = [
  { label: "Open Tasks", value: "11", icon: ListChecks, tone: "bg-accent text-accent-foreground" },
  { label: "Due This Week", value: "4", icon: CalendarDays, tone: "bg-accent text-accent-foreground" },
  { label: "Overdue", value: "1", icon: Clock, tone: "bg-destructive/10 text-destructive" },
  { label: "Blocked", value: "0", icon: Ban, tone: "bg-warning/15 text-warning" },
];

const DEADLINES = [
  { task: "Homepage wireframes", project: "Website Redesign", date: "Dec 12" },
  { task: "Push notification setup", project: "Mobile App Launch", date: "Dec 14" },
  { task: "Webhook retry logic", project: "API Integration", date: "Dec 15" },
] as const;

const ACTIVITY = [
  { who: "PN", text: "Priya moved Homepage wireframes to In Review", when: "2h ago" },
  { who: "DK", text: "Daniel completed Auth token refresh", when: "5h ago" },
  { who: "AM", text: "Aarav created project API Integration", when: "Yesterday" },
] as const;

export function DashboardMockup({ full = false }: { full?: boolean }) {
  return (
    <AppShell page="Dashboard">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-foreground sm:text-lg">
            Welcome back, Lokeshwar
          </p>
          <p className="text-[11px] text-muted-foreground">
            Here's an overview of your workspace.
          </p>
        </div>
        <PrimaryChip>Create Task</PrimaryChip>
      </div>

      <div className="grid grid-cols-2 gap-2.5 @2xl:grid-cols-4">
        {METRICS.map(({ label, value, icon: Icon, tone }) => (
          <Panel key={label} className="p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-medium text-foreground">{label}</p>
              <span className={cn("flex size-6 items-center justify-center rounded-md", tone)}>
                <Icon className="size-3.5" />
              </span>
            </div>
            <p className="mt-1 text-xl font-semibold text-foreground">{value}</p>
            <p className="text-[9px] text-muted-foreground">In the selected organization</p>
          </Panel>
        ))}
      </div>

      <div className="grid gap-2.5 @2xl:grid-cols-3">
        <Panel className="@2xl:col-span-2">
          <PanelTitle title="Task status overview" hint="Assigned to you" />
          <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
            {STATUSES.map((s) => (
              <CountTile key={s.label} label={s.label} value={s.value} />
            ))}
          </div>
          <div className="mt-3.5 border-t border-border pt-3">
            <PanelTitle title="Upcoming deadlines" hint="Next 7 days" />
            <ul className="space-y-2">
              {DEADLINES.map((d) => (
                <li key={d.task} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-foreground">{d.task}</p>
                    <p className="truncate text-[10px] text-muted-foreground">{d.project}</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-muted-foreground">{d.date}</span>
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        <Panel>
          <PanelTitle title="Project summary" />
          <div className="grid grid-cols-2 gap-2">
            <CountTile label="Total" value={3} />
            <CountTile label="Active" value={3} />
            <CountTile label="Completed" value={0} />
            <CountTile label="Archived" value={0} />
          </div>
          <ul className="mt-3 divide-y divide-border">
            {PROJECTS.map((p) => (
              <li key={p.name} className="flex items-center justify-between gap-2 py-2">
                <p className="truncate text-[11px] font-semibold text-foreground">{p.name}</p>
                <StatusBadge>ACTIVE</StatusBadge>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {full ? (
        <div className="grid gap-2.5 @md:grid-cols-2">
          <Panel>
            <PanelTitle title="Recent activity" />
            <ul className="space-y-2.5">
              {ACTIVITY.map((a) => (
                <li key={a.text} className="flex items-center gap-2">
                  <Avatar initials={a.who} />
                  <p className="min-w-0 flex-1 truncate text-[11px] text-foreground">{a.text}</p>
                  <span className="shrink-0 text-[10px] text-muted-foreground">{a.when}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel>
            <PanelTitle title="Team workload" hint="Open tasks" />
            <ul className="space-y-2.5">
              {MEMBERS.slice(0, 3).map((m) => (
                <li key={m.name} className="flex items-center gap-2">
                  <Avatar initials={m.initials} />
                  <p className="w-20 shrink-0 truncate text-[11px] text-foreground">{m.name}</p>
                  <Bar value={m.open * 22} className="flex-1" />
                  <span className="w-3 shrink-0 text-right text-[10px] font-semibold">{m.open}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      ) : null}
    </AppShell>
  );
}

const TASKS = [
  { title: "Homepage wireframes", who: "PN", status: "IN REVIEW", due: "Dec 12" },
  { title: "Push notification setup", who: "DK", status: "IN PROGRESS", due: "Dec 14" },
  { title: "Webhook retry logic", who: "AM", status: "TODO", due: "Dec 15" },
] as const;

export function ProjectsMockup() {
  return (
    <AppShell page="Projects">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-base font-semibold text-foreground">Projects</p>
          <p className="text-[11px] text-muted-foreground">Projects in Northstar Labs</p>
        </div>
        <PrimaryChip>Create Project</PrimaryChip>
      </div>
      <div className="grid gap-2.5 @md:grid-cols-2">
        {PROJECTS.slice(0, 2).map((p) => (
          <Panel key={p.name}>
            <div className="flex items-start justify-between gap-2">
              <p className="truncate text-xs font-semibold text-foreground">{p.name}</p>
              <StatusBadge>ACTIVE</StatusBadge>
            </div>
            <p className="mt-1 truncate text-[10px] text-muted-foreground">{p.note}</p>
            <div className="mt-3 flex gap-5 border-t border-border pt-2.5 text-[10px]">
              <p>
                <span className="block font-semibold text-foreground">Due</span>
                <span className="text-muted-foreground">{p.due}</span>
              </p>
              <p>
                <span className="block font-semibold text-foreground">Tasks</span>
                <span className="text-muted-foreground">{p.tasks}</span>
              </p>
            </div>
          </Panel>
        ))}
      </div>
      <Panel>
        <PanelTitle title="Tasks" hint="Website Redesign" />
        <ul className="divide-y divide-border">
          {TASKS.map((t) => (
            <li key={t.title} className="flex items-center gap-2.5 py-2">
              <Avatar initials={t.who} />
              <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-foreground">
                {t.title}
              </p>
              <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[9px] font-bold tracking-wide text-accent-foreground">
                {t.status}
              </span>
              <span className="hidden w-10 shrink-0 text-right text-[10px] text-muted-foreground sm:block">
                {t.due}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </AppShell>
  );
}

const REPORT_STATS = [
  { label: "Projects", value: "3", note: "3 active · 0 completed" },
  { label: "Tasks", value: "18", note: "7 completed · 39%" },
  { label: "Overdue tasks", value: "1", note: "Past their due date" },
  { label: "Team members", value: "4", note: "Organization workload" },
] as const;

export function ReportsMockup() {
  return (
    <AppShell page="Reports">
      <div>
        <p className="text-base font-semibold text-foreground">Reports</p>
        <p className="text-[11px] text-muted-foreground">
          Current workload and project progress in Northstar Labs
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 @2xl:grid-cols-4">
        {REPORT_STATS.map((s) => (
          <Panel key={s.label} className="p-3">
            <p className="text-[11px] text-foreground">{s.label}</p>
            <p className="text-lg font-semibold text-foreground">{s.value}</p>
            <p className="truncate text-[9px] text-muted-foreground">{s.note}</p>
          </Panel>
        ))}
      </div>
      <Panel>
        <PanelTitle title="Task status" hint="Current snapshot" />
        <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
          {STATUSES.map((s) => (
            <CountTile key={s.label} label={s.label} value={s.value} />
          ))}
        </div>
      </Panel>
      <Panel>
        <PanelTitle title="Project progress" hint="Based on visible tasks" />
        <ul className="divide-y divide-border">
          {PROJECTS.map((p) => {
            const percent = Math.round((p.done / p.tasks) * 100);
            return (
              <li key={p.name} className="flex items-center gap-3 py-2">
                <p className="min-w-0 flex-1 truncate text-[11px] font-medium text-foreground">
                  {p.name}
                </p>
                <span className="hidden text-[10px] text-muted-foreground sm:block">
                  {p.done}/{p.tasks} tasks
                </span>
                <span className="w-8 text-right text-[10px] font-semibold">{percent}%</span>
                <Bar value={percent} className="w-16 sm:w-24" />
              </li>
            );
          })}
        </ul>
      </Panel>
    </AppShell>
  );
}

export function TeamMockup() {
  return (
    <AppShell page="Team">
      <div>
        <p className="text-base font-semibold text-foreground">Team</p>
        <p className="text-[11px] text-muted-foreground">Members of Northstar Labs</p>
      </div>
      <Panel>
        <ul className="divide-y divide-border">
          {MEMBERS.map((m) => (
            <li key={m.name} className="flex items-center gap-2.5 py-2">
              <Avatar initials={m.initials} className="size-7" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold text-foreground">{m.name}</p>
                <p className="truncate text-[10px] text-muted-foreground">{m.dept}</p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold tracking-wide",
                  m.role === "Admin"
                    ? "bg-primary text-primary-foreground"
                    : m.role === "Team Lead"
                      ? "bg-accent text-accent-foreground"
                      : "bg-muted text-muted-foreground",
                )}
              >
                {m.role.toUpperCase()}
              </span>
            </li>
          ))}
        </ul>
      </Panel>
      <div className="grid grid-cols-3 gap-2.5">
        {[
          { name: "Engineering", count: 2 },
          { name: "Design", count: 1 },
          { name: "Operations", count: 1 },
        ].map((d) => (
          <Panel key={d.name} className="p-3">
            <Building2 className="size-3.5 text-primary" />
            <p className="mt-1.5 truncate text-[11px] font-semibold text-foreground">{d.name}</p>
            <p className="text-[10px] text-muted-foreground">
              {d.count} {d.count === 1 ? "member" : "members"}
            </p>
          </Panel>
        ))}
      </div>
    </AppShell>
  );
}

/* Small previews used inside the feature cards. */
export type FeatureKind =
  | "org"
  | "project"
  | "task"
  | "roles"
  | "departments"
  | "reports"
  | "workload"
  | "activity";

function Row({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] text-foreground">
      {children}
    </div>
  );
}

export function FeaturePreview({ kind }: { kind: FeatureKind }) {
  switch (kind) {
    case "org":
      return (
        <div className="space-y-1.5">
          <Row>
            <span className="flex size-5 items-center justify-center rounded-md bg-navy text-[9px] font-bold text-navy-foreground">
              N
            </span>
            <span className="flex-1 truncate font-semibold">Northstar Labs</span>
            <span className="text-[10px] text-muted-foreground">4 members</span>
          </Row>
          <div className="flex gap-1 pl-1">
            {MEMBERS.map((m) => (
              <Avatar key={m.name} initials={m.initials} />
            ))}
          </div>
        </div>
      );
    case "project":
      return (
        <div className="space-y-1.5">
          {PROJECTS.slice(0, 2).map((p) => (
            <Row key={p.name}>
              <span className="flex-1 truncate font-semibold">{p.name}</span>
              <StatusBadge>ACTIVE</StatusBadge>
            </Row>
          ))}
        </div>
      );
    case "task":
      return (
        <div className="space-y-1.5">
          <Row>
            <Avatar initials="PN" className="size-5" />
            <span className="flex-1 truncate font-semibold">Homepage wireframes</span>
          </Row>
          <div className="flex flex-wrap gap-1">
            {STATUSES.map((s) => (
              <span
                key={s.label}
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[8px] font-bold tracking-wide",
                  s.label === "IN REVIEW"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground",
                )}
              >
                {s.label}
              </span>
            ))}
          </div>
        </div>
      );
    case "roles":
      return (
        <div className="space-y-1.5">
          {["Admin", "Team Lead", "Employee"].map((role, i) => (
            <Row key={role}>
              <span
                className={cn("size-2 rounded-full", i === 0 ? "bg-primary" : "bg-primary/40")}
              />
              <span className="font-semibold">{role}</span>
            </Row>
          ))}
        </div>
      );
    case "departments":
      return (
        <div className="space-y-1.5">
          {[
            ["Engineering", "2"],
            ["Design", "1"],
            ["Operations", "1"],
          ].map(([name, count]) => (
            <Row key={name}>
              <Building2 className="size-3 text-primary" />
              <span className="flex-1 font-semibold">{name}</span>
              <span className="text-[10px] text-muted-foreground">{count}</span>
            </Row>
          ))}
        </div>
      );
    case "reports":
      return (
        <div className="space-y-2.5 rounded-lg border border-border bg-card p-2.5">
          {PROJECTS.map((p) => (
            <div key={p.name} className="flex items-center gap-2 text-[10px]">
              <span className="w-24 truncate text-foreground">{p.name}</span>
              <Bar value={Math.round((p.done / p.tasks) * 100)} className="flex-1" />
            </div>
          ))}
        </div>
      );
    case "workload":
      return (
        <div className="space-y-2 rounded-lg border border-border bg-card p-2.5">
          {MEMBERS.slice(0, 3).map((m) => (
            <div key={m.name} className="flex items-center gap-2">
              <Avatar initials={m.initials} className="size-5" />
              <Bar value={m.open * 22} className="flex-1" />
              <span className="text-[10px] font-semibold text-foreground">{m.open}</span>
            </div>
          ))}
        </div>
      );
    case "activity":
      return (
        <ul className="space-y-2 border-l border-border pl-3">
          {ACTIVITY.map((a) => (
            <li key={a.text} className="relative text-[10px] leading-snug text-foreground">
              <span className="absolute top-1 -left-[15px] size-1.5 rounded-full bg-primary" />
              <span className="line-clamp-1">{a.text}</span>
            </li>
          ))}
        </ul>
      );
  }
}
