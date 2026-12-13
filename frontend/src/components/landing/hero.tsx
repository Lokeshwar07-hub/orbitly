import { Link } from "react-router-dom";
import { ArrowRight, Building2, LayoutDashboard, ListChecks, TrendingUp } from "./icons";

import { AUTH_ROUTES } from "../../lib/site";

import { BrowserFrame, DashboardMockup } from "./mockups";
import { Container, Eyebrow, Reveal } from "./section";

const HIGHLIGHTS = [
  { icon: Building2, label: "Organization-Based Workspaces" },
  { icon: LayoutDashboard, label: "Role-Based Dashboards" },
  { icon: ListChecks, label: "Project & Task Management" },
  { icon: TrendingUp, label: "Team Progress Tracking" },
];

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-hero pt-28 sm:pt-32">
      <Container className="text-center">
        <Reveal>
          <Eyebrow>Organization &amp; Team Productivity Platform</Eyebrow>
          <h1 className="mx-auto mt-6 max-w-4xl font-display text-[3.25rem] leading-[0.98] tracking-tight text-balance sm:text-7xl lg:text-[6rem]">
            Your Team's Work. <br className="hidden sm:block" />
            Finally, <em className="text-primary">In Orbit.</em>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground sm:text-xl">
            Projects, tasks, and teams in one connected workspace.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to={AUTH_ROUTES.signup} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-7 text-base font-medium text-primary-foreground shadow transition-transform hover:-translate-y-0.5 hover:bg-primary/90 sm:w-auto">Get Started <ArrowRight className="size-4 shrink-0" /></Link>
            <a href="#product" className="inline-flex h-12 w-full items-center justify-center rounded-full border border-border bg-card px-7 text-base font-medium text-foreground transition-transform hover:-translate-y-0.5 sm:w-auto">Explore Orbitly</a>
          </div>
        </Reveal>
      </Container>

      <Container className="relative mt-12 max-w-6xl sm:mt-14">
        <div
          aria-hidden="true"
          className="absolute inset-x-10 top-10 bottom-0 rounded-full bg-primary/25 blur-3xl"
        />
        <Reveal delay={150} className="relative">
          <div className="float-slow">
            <BrowserFrame>
              <DashboardMockup full />
            </BrowserFrame>
          </div>
        </Reveal>
        <p className="relative mt-6 text-center text-xs text-muted-foreground">
          Illustrative preview with sample data.
        </p>
      </Container>

      <Container className="mt-10 pb-4 sm:mt-14">
        <Reveal>
          <ul className="grid grid-cols-2 overflow-hidden rounded-2xl border border-border bg-card shadow-soft lg:grid-cols-4 lg:divide-x lg:divide-border">
            {HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 px-4 py-4 sm:px-6">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                  <Icon className="size-4" />
                </span>
                <span className="text-sm leading-snug font-semibold text-foreground">{label}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </Container>
    </section>
  );
}
