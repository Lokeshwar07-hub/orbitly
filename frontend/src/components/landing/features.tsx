import {
  Activity,
  BarChart3,
  Building2,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  Network,
  Users,
  type LandingIcon,
} from "./icons";

import { FeaturePreview, type FeatureKind } from "./mockups";
import { Container, Reveal, SectionHeading } from "./section";

const FEATURES: { kind: FeatureKind; icon: LandingIcon; title: string; text: string }[] = [
  {
    kind: "org",
    icon: Building2,
    title: "Organization Management",
    text: "Create organizations, manage members, and keep teams organized inside dedicated workspaces.",
  },
  {
    kind: "project",
    icon: FolderKanban,
    title: "Project Management",
    text: "Create projects, manage their lifecycle, and monitor active work across your organization.",
  },
  {
    kind: "task",
    icon: ListChecks,
    title: "Task Assignment",
    text: "Create tasks, assign team members, track deadlines, and manage task status through a clear workflow.",
  },
  {
    kind: "roles",
    icon: LayoutDashboard,
    title: "Role-Based Dashboards",
    text: "Give admins, team leads, and employees access to dashboards tailored to their role and responsibilities.",
  },
  {
    kind: "departments",
    icon: Network,
    title: "Department Management",
    text: "Organize teams into departments and manage department membership.",
  },
  {
    kind: "reports",
    icon: BarChart3,
    title: "Reports & Analytics",
    text: "View project progress, task status, workload, overdue tasks, and organization-level summaries.",
  },
  {
    kind: "workload",
    icon: Users,
    title: "Team Workload",
    text: "Understand assigned and open work across team members and projects.",
  },
  {
    kind: "activity",
    icon: Activity,
    title: "Activity Tracking",
    text: "Keep track of task updates and important organization activity.",
  },
];

export function Features() {
  return (
    <section id="features" className="py-16 sm:py-20">
      <Container>
        <SectionHeading
          eyebrow="Features"
          title="Everything Your Team Needs to Stay Organized."
          description="Orbitly connects project planning, task execution, and team progress in one structured workspace."
        />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ kind, icon: Icon, title, text }, i) => (
            <Reveal key={title} delay={(i % 4) * 70} className="h-full">
              <article className="group flex h-full flex-col rounded-3xl border border-border bg-card p-4 shadow-soft transition duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-float">
                <div className="flex h-32 flex-col justify-center rounded-2xl bg-stage p-3.5">
                  <FeaturePreview kind={kind} />
                </div>
                <span className="mt-4 flex size-9 items-center justify-center rounded-xl bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-4" />
                </span>
                <h3 className="mt-3 text-lg font-semibold tracking-tight">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </Container>
    </section>
  );
}
