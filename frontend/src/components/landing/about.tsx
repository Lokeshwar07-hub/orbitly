import { Check, Github, Globe, Linkedin, Mail, type LandingIcon } from "./icons";

import creatorPhoto from "../../assets/creator-profile.png";

import { CREATOR, TECH_STACK } from "../../lib/site";

import { Container, Eyebrow, Reveal, SectionHeading } from "./section";

const OVERVIEW = [
  "Full-Stack Web Application",
  "Multi-Tenant Organization Management",
  "Role-Based Access Control",
  "Secure Session-Based Authentication",
  "Project and Task Workflow Management",
  "Team Progress and Reporting",
];

const CONTACTS: { icon: LandingIcon; label: string; href: string; external: boolean }[] = [
  { icon: Mail, label: "Email", href: `mailto:${CREATOR.email}`, external: false },
  { icon: Linkedin, label: "LinkedIn", href: CREATOR.linkedin, external: true },
  { icon: Globe, label: "Portfolio", href: CREATOR.portfolio, external: true },
  { icon: Github, label: "GitHub", href: CREATOR.github, external: true },
];

function externalProps(external: boolean) {
  return external ? { target: "_blank", rel: "noopener noreferrer" } : {};
}

function TechBadges() {
  return (
    <ul className="flex flex-wrap gap-2">
      {TECH_STACK.map((tech) => (
        <li
          key={tech}
          className="rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-medium text-foreground"
        >
          {tech}
        </li>
      ))}
    </ul>
  );
}

export function About() {
  return (
    <section id="about" className="border-t border-border bg-card py-16 sm:py-20">
      <Container>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          <Reveal>
            <Eyebrow>About Orbitly</Eyebrow>
            <h2 className="mt-4 font-display text-4xl leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Built to Bring Teamwork Into Focus.
            </h2>
            <div className="mt-5 space-y-3 text-base leading-relaxed text-muted-foreground sm:text-lg">
              <p>
                Orbitly is a full-stack organization and task management platform designed to
                simplify how teams organize work, assign responsibilities, and track execution.
              </p>
              <p>
                It brings organizations, departments, projects, tasks, team dashboards, reports, and
                activity tracking together into one connected application.
              </p>
              <p>
                The project was built to explore real-world software engineering, multi-tenant
                application architecture, secure authentication, database design, and modern
                full-stack development.
              </p>
            </div>
            <h3 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-foreground uppercase">
              Technology stack
            </h3>
            <TechBadges />
          </Reveal>

          <Reveal delay={120}>
            <div className="relative overflow-hidden rounded-[2rem] bg-cta p-6 text-navy-foreground shadow-float sm:p-8">
              <div
                aria-hidden="true"
                className="absolute -top-24 -right-24 size-72 rounded-full border border-navy-foreground/15"
              />
              <div
                aria-hidden="true"
                className="absolute -top-10 -right-10 size-44 rounded-full border border-navy-foreground/15"
              />
              <p className="relative text-sm font-semibold tracking-wide text-navy-muted uppercase">
                Project overview
              </p>
              <ul className="relative mt-6 space-y-3">
                {OVERVIEW.map((item) => (
                  <li key={item} className="flex items-center gap-3.5 text-base font-medium sm:text-lg">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy-foreground/15">
                      <Check className="size-3.5" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}

export function Creator() {
  return (
    <section id="creator" className="py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="The Creator" title="Meet the Developer Behind Orbitly." />
        <Reveal className="mx-auto mt-10 max-w-4xl">
          <article className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-soft">
            <div className="h-24 bg-stage" />
            <div className="px-6 pb-7 sm:px-10 sm:pb-8">
              <img
                src={creatorPhoto}
                alt={`Portrait of ${CREATOR.name}`}
                width={96}
                height={96}
                loading="lazy"
                decoding="async"
                className="-mt-12 size-24 rounded-full bg-navy object-cover object-[50%_30%] ring-8 ring-card"
              />
              <h3 className="mt-4 font-display text-4xl tracking-tight">{CREATOR.name}</h3>
              <p className="mt-1 font-medium text-primary">{CREATOR.role}</p>
              <div className="mt-5 space-y-3 leading-relaxed text-muted-foreground">
                <p>
                  I'm a Computer Science student and developer driven by a passion for engineering
                  scalable software, building intuitive digital experiences, and solving real-world
                  problems through code. From full-stack development and backend architecture to
                  exploring emerging AI technologies, I enjoy turning ideas into meaningful products
                  and pushing the boundaries of what I can build.
                </p>
                <p>
                  Orbitly is a full-stack team productivity platform bringing projects, tasks, and collaboration into one workspace. Built with secure authentication, role-based dashboards, and AI-powered capabilities to streamline team workflows.
                </p>
              </div>
              <div className="mt-6">
                <TechBadges />
              </div>
              <ul
                id="contact"
                aria-label="Contact links"
                className="mt-6 flex scroll-mt-28 flex-wrap gap-2.5 border-t border-border pt-6"
              >
                {CONTACTS.map(({ icon: Icon, label, href, external }) => (
                  <li key={label}>
                    <a
                      href={href}
                      {...externalProps(external)}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition hover:-translate-y-0.5 hover:border-primary hover:text-primary"
                    >
                      <Icon className="size-4" />
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </Reveal>
      </Container>
    </section>
  );
}
