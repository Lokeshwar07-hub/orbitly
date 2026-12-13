import { Link } from "react-router-dom";
import { Menu, X } from "./icons";
import { useState } from "react";

import { AUTH_ROUTES, NAV_LINKS } from "../../lib/site";

import { Logo } from "./logo";

export function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6">
      <div className="mx-auto max-w-6xl rounded-2xl border border-border bg-background/80 shadow-soft backdrop-blur-xl">
        <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-5">
          <a href="#top" aria-label="Orbitly home" className="text-base text-foreground">
            <Logo />
          </a>

          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link to={AUTH_ROUTES.login} className="hidden h-9 items-center justify-center rounded-full px-4 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground sm:inline-flex">Login</Link>
            <Link to={AUTH_ROUTES.signup} className="hidden h-9 items-center justify-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90 sm:inline-flex">Get Started</Link>
            <button
              type="button"
              className="inline-flex size-9 items-center justify-center rounded-full transition-colors hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring lg:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>

        {open ? (
          <nav aria-label="Mobile" className="border-t border-border px-3 pt-2 pb-4 lg:hidden">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="block rounded-xl px-3 py-3 text-base font-medium text-foreground transition-colors hover:bg-accent"
              >
                {link.label}
              </a>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
              <Link to={AUTH_ROUTES.login} className="inline-flex h-9 items-center justify-center rounded-full border border-input bg-background px-4 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground">Login</Link>
              <Link to={AUTH_ROUTES.signup} className="inline-flex h-9 items-center justify-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90">Get Started</Link>
            </div>
          </nav>
        ) : null}
      </div>
    </header>
  );
}
