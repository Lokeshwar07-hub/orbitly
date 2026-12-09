import type { ReactNode } from "react";
import orbitlyMark from "../assets/orbitly-mark.svg";

export function AuthLayout({ children, headerContent, welcome = false }: { children: ReactNode; headerContent?: ReactNode; welcome?: boolean }) {
  return (
    <div className={`app-shell${welcome ? " app-shell--welcome" : ""}`}>
      <header className="site-header">
        <a className="brand" href="/" aria-label="Orbitly account access">
          <img src={orbitlyMark} width="28" height="28" alt="" />
          <span>orbitly</span>
        </a>
        <span className="header-caption">{welcome ? "" : "Account access"}</span>
        {welcome && headerContent}
      </header>
      <main className="page-content">{children}</main>
      <footer className="site-footer">
        <span>© 2026 Orbitly</span>
        <span>{welcome ? "One team. Everything in sync." : "Your organization. Your work. One place."}</span>
      </footer>
    </div>
  );
}
