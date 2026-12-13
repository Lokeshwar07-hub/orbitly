import { Link } from "react-router-dom";
import { ArrowRight } from "./icons";

import { AUTH_ROUTES, CREATOR } from "../../lib/site";

import { Logo } from "./logo";
import { Container, Reveal } from "./section";

export function FinalCta() {
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <Reveal>
          <div className="relative overflow-hidden rounded-[2.5rem] bg-cta px-6 py-12 text-center text-navy-foreground shadow-float sm:px-12 sm:py-16">
            <div
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 size-[44rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-navy-foreground/10"
            />
            <div
              aria-hidden="true"
              className="absolute top-1/2 left-1/2 size-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-navy-foreground/10"
            />
            <h2 className="relative mx-auto max-w-3xl font-display text-5xl leading-[1.02] tracking-tight text-balance sm:text-6xl lg:text-7xl">
              Bring Your Team's Work Into Orbit.
            </h2>
            <p className="relative mx-auto mt-5 max-w-xl text-lg text-navy-muted">
              Organize projects, assign tasks, and keep your team moving forward with Orbitly.
            </p>
            <div className="relative mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to={AUTH_ROUTES.signup} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-navy-foreground px-7 text-base font-medium text-navy shadow transition-transform hover:-translate-y-0.5 hover:bg-navy-foreground/90 sm:w-auto">Get Started <ArrowRight className="size-4 shrink-0" /></Link>
              <Link to={AUTH_ROUTES.login} className="inline-flex h-12 w-full items-center justify-center rounded-full border border-navy-foreground/30 bg-transparent px-7 text-base font-medium text-navy-foreground transition-transform hover:-translate-y-0.5 hover:bg-navy-foreground/10 sm:w-auto">Sign In</Link>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

const linkClass = "text-[13px] text-muted-foreground transition-colors hover:text-primary";
const headingClass = "text-xs font-semibold tracking-wide text-foreground uppercase";
const listClass = "mt-2.5 space-y-1 leading-tight";
const external = { target: "_blank", rel: "noopener noreferrer" };

export function Footer() {
  return (
    <footer className="border-t border-border bg-card">
      <Container className="grid gap-x-12 gap-y-6 py-8 md:grid-cols-[1.3fr_2fr]">
        <div>
          <Logo className="text-base text-foreground" />
          <p className="mt-2.5 max-w-xs text-[13px] leading-snug text-muted-foreground">
            An organization and team productivity platform that keeps projects, tasks, and teams in
            one connected workspace.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-x-6">
          <nav aria-label="Product">
            <p className={headingClass}>Product</p>
            <ul className={listClass}>
              <li><a href="#features" className={linkClass}>Features</a></li>
              <li><a href="#about" className={linkClass}>About</a></li>
              <li><a href="#contact" className={linkClass}>Contact</a></li>
            </ul>
          </nav>
          <nav aria-label="Account">
            <p className={headingClass}>Account</p>
            <ul className={listClass}>
              <li><Link to={AUTH_ROUTES.login} className={linkClass}>Login</Link></li>
              <li><Link to={AUTH_ROUTES.signup} className={linkClass}>Signup</Link></li>
            </ul>
          </nav>
          <nav aria-label="Connect">
            <p className={headingClass}>Connect</p>
            <ul className={listClass}>
              <li><a href={CREATOR.github} {...external} className={linkClass}>GitHub</a></li>
              <li><a href={CREATOR.linkedin} {...external} className={linkClass}>LinkedIn</a></li>
              <li><a href={CREATOR.portfolio} {...external} className={linkClass}>Portfolio</a></li>
              <li><a href={`mailto:${CREATOR.email}`} className={linkClass}>Email</a></li>
            </ul>
          </nav>
        </div>
      </Container>
      <div className="border-t border-border">
        <Container className="flex flex-col gap-1 py-3.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Orbitly. All rights reserved.</p>
          <p>Built by {CREATOR.name}</p>
        </Container>
      </div>
    </footer>
  );
}
