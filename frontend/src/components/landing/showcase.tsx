import { BarChart3, FolderKanban, LayoutDashboard, Users, type LandingIcon } from "./icons";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";

import {
  BrowserFrame,
  DashboardMockup,
  ProjectsMockup,
  ReportsMockup,
  TeamMockup,
} from "./mockups";
import { Container, Reveal, SectionHeading } from "./section";

const SHOWCASES: { icon: LandingIcon; title: string; text: string; visual: ReactNode }[] = [
  {
    icon: LayoutDashboard,
    title: "Workspace Dashboard",
    text: "Get a clear overview of tasks, deadlines, projects, and team activity from one central workspace.",
    visual: <DashboardMockup />,
  },
  {
    icon: FolderKanban,
    title: "Task & Project Management",
    text: "Organize projects, assign responsibilities, and follow task progress through a structured workflow.",
    visual: <ProjectsMockup />,
  },
  {
    icon: BarChart3,
    title: "Reports & Progress",
    text: "Understand project completion, task status, overdue work, and team workload through a clear reporting interface.",
    visual: <ReportsMockup />,
  },
  {
    icon: Users,
    title: "Role-Based Team Management",
    text: "Keep organization members, departments, and responsibilities organized with role-based access.",
    visual: <TeamMockup />,
  },
];

export function Showcase() {
  return (
    <section id="product" className="border-y border-border bg-card py-16 sm:py-20">
      <Container>
        <SectionHeading
          eyebrow="Product"
          title="Designed Around the Way Teams Actually Work."
        />
        <div className="mt-12 space-y-14 sm:mt-14 sm:space-y-20">
          {SHOWCASES.map(({ icon: Icon, title, text, visual }, i) => (
            <div key={title} className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
              <Reveal className={cn("lg:col-span-4", i % 2 === 1 && "lg:order-2")}>
                <span className="flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                  <Icon className="size-5" />
                </span>
                <p className="mt-5 text-sm font-semibold text-primary">0{i + 1}</p>
                <h3 className="mt-2 font-display text-3xl leading-tight tracking-tight sm:text-4xl">
                  {title}
                </h3>
                <p className="mt-3 text-base leading-relaxed text-muted-foreground">{text}</p>
              </Reveal>
              <Reveal delay={100} className="min-w-0 lg:col-span-8">
                <div className="rounded-[2rem] bg-stage p-3 sm:p-6">
                  <BrowserFrame className="transition-transform duration-500 hover:-translate-y-1">
                    {visual}
                  </BrowserFrame>
                </div>
              </Reveal>
            </div>
          ))}
        </div>
        <p className="mt-10 text-center text-xs text-muted-foreground">
          Previews are illustrative and use sample data.
        </p>
      </Container>
    </section>
  );
}

const STEPS = [
  {
    title: "Create Your Workspace",
    text: "Set up your organization and bring your team into a shared workspace.",
  },
  {
    title: "Organize Projects and Assign Tasks",
    text: "Break work into projects and tasks, assign responsibilities, and establish deadlines.",
  },
  {
    title: "Track Progress and Deliver",
    text: "Monitor task statuses, project progress, workload, and activity from one central dashboard.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="py-16 sm:py-20">
      <Container>
        <SectionHeading
          eyebrow="How It Works"
          title="From Planning to Progress in Three Simple Steps."
        />
        <div className="relative mt-10">
          <div
            aria-hidden="true"
            className="absolute top-11 right-[16%] left-[16%] hidden border-t-2 border-dashed border-primary/30 lg:block"
          />
          <ol className="grid gap-5 lg:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <Reveal delay={i * 120} className="h-full">
                  <div className="relative h-full rounded-3xl border border-border bg-card p-6 shadow-soft transition duration-300 hover:-translate-y-1 hover:shadow-float">
                    <span className="flex size-12 items-center justify-center rounded-full bg-navy font-display text-xl text-navy-foreground ring-8 ring-background">
                      0{i + 1}
                    </span>
                    <h3 className="mt-5 text-xl font-semibold tracking-tight">{step.title}</h3>
                    <p className="mt-2 leading-relaxed text-muted-foreground">{step.text}</p>
                  </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}
