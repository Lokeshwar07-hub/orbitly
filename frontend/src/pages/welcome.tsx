import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthLayout } from "../components/auth-layout";
import { useAuth } from "../state/auth-context";
import teamIcon from "../assets/team.svg";
import projectsIcon from "../assets/projects.svg";
import userIcon from "../assets/user.svg";

const roleName = { ADMIN: "Admin", TEAM_LEAD: "Team Lead", EMPLOYEE: "Employee" } as const;

export function WelcomePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  if (!user) return null;
  const membership = user.memberships?.[0];
  const logout = async () => {
    try { await signOut(); navigate("/login", { replace: true }); }
    catch (cause) { setLogoutError(cause instanceof Error ? cause.message : "Unable to log out. Please try again."); }
  };

  return <AuthLayout welcome headerContent={<div className="account-menu-wrap">
      <button className="account-trigger" type="button" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>
        <span className="avatar"><img src={userIcon} width="20" height="20" alt="" /></span>
        <span className="account-identity"><strong>{user.name}</strong><small>{user.email}</small></span><span className="chevron" aria-hidden="true">⌄</span>
      </button>
      {menuOpen && <div className="account-popover" role="menu"><small>SIGNED IN AS</small><span>{user.email}</span><button type="button" role="menuitem" onClick={() => void logout()}>Log out</button></div>}
    </div>}>
    <section className="welcome-content">
      <div className="welcome-heading"><h1>Welcome to Orbitly, {user.name.split(" ")[0]}</h1><p>You’re signed in. Let’s get you settled into your workspace.</p></div>
      <section className="workspace-card">
        <div className="workspace-identity"><img src={teamIcon} width="24" height="24" alt="" /><div><span className="eyebrow">YOUR ORGANIZATION</span><strong>{membership?.organization.name ?? "No organization connected"}</strong></div>
          {membership && <span className="role-badge">{roleName[membership.role]}</span>}
        </div>
        <div className="workspace-action"><div><p>{membership ? "Your team’s projects, tasks and updates live here." : "Your account is ready. An organization admin can invite you to a workspace."}</p><small>{membership ? "Your access is managed by your organization admin." : "Organization access is managed through membership invitations."}</small></div>
          {membership && <button type="button" className="primary-button workspace-button" onClick={() => setLogoutError("Workspace pages are not part of this authentication frontend yet.")}>Enter workspace</button>}
        </div>
      </section>
      <div className="welcome-panels">
        <section className="getting-started panel-card"><header><h2>Getting started</h2><span>{membership ? "2 of 3 complete" : "1 of 3 complete"}</span></header>
          <div className="step-row"><span className="step-check">✓</span><div><strong>Create your account</strong><small>Signed in as {user.name}</small></div></div>
          <div className="step-row"><span className={membership ? "step-check" : "step-number"}>{membership ? "✓" : "2"}</span><div><strong>Connect with your organization</strong><small>{membership ? `${membership.organization.name} · ${roleName[membership.role]}` : "Waiting for an organization invitation"}</small></div></div>
          <div className="step-row"><span className="step-number">3</span><div><strong>Explore your workspace</strong><small>Find your team and discover projects</small></div></div>
        </section>
        <section className="projects-card panel-card"><img src={projectsIcon} width="24" height="24" alt="" /><h2>A fresh start for your work</h2><p>Your team’s projects and tasks will appear here when they’re available to you.</p><button className="secondary-button" type="button" onClick={() => setLogoutError("Workspace pages are not part of this authentication frontend yet.")}>Explore workspace</button></section>
      </div>
      <p className="welcome-note">Only projects you’re a member of will appear in your workspace.</p>
      {logoutError && <p className="welcome-alert" role="status">{logoutError}</p>}
    </section>
  </AuthLayout>;
}
