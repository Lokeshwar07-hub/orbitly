import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../state/auth-context";
import { organizationApi, taskApi, type DashboardActivity, type Organization, type Task } from "../api/client";
import "../dashboard.css";

const icons = {
  dashboard: new URL("../assets/dashboard/orbitly-mark.svg", import.meta.url).href,
  overview: new URL("../assets/dashboard/dashboard.svg", import.meta.url).href,
  active: new URL("../assets/dashboard/active-indicator.svg", import.meta.url).href,
  tasks: new URL("../assets/dashboard/tasks.svg", import.meta.url).href,
  projects: new URL("../assets/dashboard/projects.svg", import.meta.url).href,
  team: new URL("../assets/dashboard/team.svg", import.meta.url).href,
  departments: new URL("../assets/dashboard/departments.svg", import.meta.url).href,
  reports: new URL("../assets/dashboard/reports.svg", import.meta.url).href,
  settings: new URL("../assets/dashboard/settings.svg", import.meta.url).href,
  chevrons: new URL("../assets/dashboard/chevrons-up-down.svg", import.meta.url).href,
  search: new URL("../assets/dashboard/search.svg", import.meta.url).href,
  notification: new URL("../assets/dashboard/notification-unread.svg", import.meta.url).href,
};

const navigation = [
  { label: "My Tasks", icon: icons.tasks, to: "/my-tasks" },
  { label: "Projects", icon: icons.projects, to: "/projects" },
  { label: "Team", icon: icons.team, to: "/members" },
  { label: "Departments", icon: icons.departments, to: "/departments" },
  { label: "Reports", icon: icons.reports, to: "/reports" },
  { label: "My Settings", icon: icons.settings, to: "/settings" },
];

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "U";
}

export function WorkspaceLayout({ children, onOrganizationChange, onOrganizationsChange, initialOrganizationId }: { children: ReactNode | ((organization: Organization | null) => ReactNode); onOrganizationChange?: (organization: Organization | null) => void; onOrganizationsChange?: (reload: (selectId?: string) => Promise<boolean>) => void; initialOrganizationId?: string }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const sectionTitle = location.pathname.startsWith("/departments") ? "Departments"
    : location.pathname.startsWith("/reports") ? "Reports"
      : location.pathname.startsWith("/settings") ? "My Settings"
        : location.pathname.startsWith("/members") ? "Team"
          : location.pathname.startsWith("/my-tasks") ? "My Tasks"
            : location.pathname.startsWith("/projects") || location.pathname.includes("/projects/") ? "Projects"
              : "Dashboard";
  const organizationStorageKey = user?.id ? `orbitly:selected-organization:${user.id}` : null;
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationsLoading, setOrganizationsLoading] = useState(true);
  const [organizationsError, setOrganizationsError] = useState<string | null>(null);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);
  const organizationRequestId = useRef(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [organizationMenuOpen, setOrganizationMenuOpen] = useState(false);
  const [organizationMenuPosition, setOrganizationMenuPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const organizationPickerRef = useRef<HTMLDivElement>(null);
  const organizationTriggerRef = useRef<HTMLButtonElement>(null);
  const organizationOptionRefs = useRef<HTMLButtonElement[]>([]);
  const [searchValue, setSearchValue] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<Array<{ task: Task; project: { id: string; name: string } }>>([]);
  const [searchRetry, setSearchRetry] = useState(0);
  const searchRequestId = useRef(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activityItems, setActivityItems] = useState<DashboardActivity[]>([]);
  const [activityRetry, setActivityRetry] = useState(0);
  const activityRequestId = useRef(0);
  const activityRef = useRef<HTMLDivElement>(null);
  const loadOrganizations = useCallback(async (selectId?: string): Promise<boolean> => {
    const requestId = ++organizationRequestId.current;
    setOrganizationsLoading(true);
    setOrganizationsError(null);
    try {
      const items = await organizationApi.list();
      if (requestId !== organizationRequestId.current) return false;
      setOrganizations(items);
      let storedId: string | null = null;
      try { storedId = organizationStorageKey ? window.localStorage.getItem(organizationStorageKey) : null; } catch { /* Storage can be unavailable in private browsing. */ }
      const requestedId = selectId ?? initialOrganizationId;
      const preferredId = requestedId ?? storedId;
      const preferredIsAvailable = !!preferredId && items.some((item) => item.id === preferredId);
      setSelectionNotice(preferredId && !preferredIsAvailable
        ? "Your previously selected organization is unavailable. Showing an organization you can access."
        : null);
      setSelectedOrganizationId((current) => {
        if (preferredIsAvailable) return preferredId;
        if (preferredId) return items[0]?.id ?? "";
        return items.some((item) => item.id === current) ? current : items[0]?.id ?? "";
      });
      return true;
    } catch (error) {
      if (requestId !== organizationRequestId.current) return false;
      setOrganizationsError(error instanceof Error ? error.message : "Unable to load organizations.");
      return false;
    } finally { if (requestId === organizationRequestId.current) setOrganizationsLoading(false); }
  }, [initialOrganizationId, organizationStorageKey]);
  useEffect(() => {
    void loadOrganizations();
  }, [user?.id, loadOrganizations]);
  useEffect(() => { onOrganizationsChange?.(loadOrganizations); }, [onOrganizationsChange, loadOrganizations]);
  const selectedOrganization = organizations.find((organization) => organization.id === selectedOrganizationId) ?? null;
  useEffect(() => { onOrganizationChange?.(selectedOrganization); }, [selectedOrganization, onOrganizationChange]);
  const selectOrganization = (organizationId: string) => {
    setSelectedOrganizationId(organizationId);
    setOrganizationMenuOpen(false);
    organizationTriggerRef.current?.focus();
    setSearchValue(""); setSearchResults([]); setSearchError(null); setSearchOpen(false);
    setActivityItems([]); setActivityOpen(false); setActivityError(null);
    setSelectionNotice(null);
    try { if (organizationStorageKey && organizationId) window.localStorage.setItem(organizationStorageKey, organizationId); } catch { /* Keep the in-memory selection if storage is unavailable. */ }
  };
  useEffect(() => {
    if (!organizationStorageKey || !selectedOrganization) return;
    try { window.localStorage.setItem(organizationStorageKey, selectedOrganization.id); } catch { /* Keep the in-memory selection if storage is unavailable. */ }
  }, [organizationStorageKey, selectedOrganization?.id]);

  const openOrganizationMenu = () => {
    const bounds = organizationTriggerRef.current?.getBoundingClientRect();
    if (bounds) {
      const width = Math.min(280, Math.max(220, window.innerWidth - 24));
      const left = bounds.width < 100 && window.innerWidth > 640
        ? Math.min(bounds.right + 8, window.innerWidth - width - 12)
        : Math.max(12, Math.min(bounds.left, window.innerWidth - width - 12));
      setOrganizationMenuPosition({ top: Math.max(12, Math.min(bounds.bottom + 8, window.innerHeight - 340)), left, width });
    }
    setOrganizationMenuOpen((open) => !open);
  };
  const organizationMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target === organizationTriggerRef.current && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      if (!organizations.length) return;
      event.preventDefault();
      if (!organizationMenuOpen) openOrganizationMenu();
      const index = event.key === "ArrowDown" ? 0 : organizations.length - 1;
      window.requestAnimationFrame(() => organizationOptionRefs.current[index]?.focus());
      return;
    }
    if (!organizationMenuOpen) return;
    if (event.key === "Escape") { setOrganizationMenuOpen(false); organizationTriggerRef.current?.focus(); return; }
    if (!organizations.length || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const activeIndex = organizationOptionRefs.current.findIndex((option) => option === document.activeElement);
    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? organizations.length - 1
      : event.key === "ArrowDown" ? (activeIndex + 1) % organizations.length
        : (activeIndex <= 0 ? organizations.length - 1 : activeIndex - 1);
    organizationOptionRefs.current[nextIndex]?.focus();
  };
  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (organizationPickerRef.current && !organizationPickerRef.current.contains(event.target as Node)) setOrganizationMenuOpen(false);
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) setSearchOpen(false);
      if (activityRef.current && !activityRef.current.contains(event.target as Node)) setActivityOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOrganizationMenuOpen(false); setSearchOpen(false); setActivityOpen(false); }
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOnOutsidePointer); document.removeEventListener("keydown", closeOnEscape); };
  }, []);
  useEffect(() => {
    const query = searchValue.trim().toLowerCase();
    const organizationId = selectedOrganization?.id;
    const requestId = ++searchRequestId.current;
    if (!organizationId || query.length < 2) { setSearchResults([]); setSearchLoading(false); setSearchError(null); return; }
    const timer = window.setTimeout(() => {
      setSearchLoading(true); setSearchError(null);
      void Promise.all([
        organizationApi.listProjects(organizationId).then(async (projects) => {
          const taskLists = await Promise.all(projects.map(async (project) => ({ project, tasks: await taskApi.listForProject(organizationId, project.id) })));
          return taskLists.flatMap(({ project, tasks }) => tasks.filter((task) => `${task.title} ${task.description ?? ""} ${task.status} ${task.priority} ${project.name}`.toLowerCase().includes(query)).map((task) => ({ task, project: { id: project.id, name: project.name } })));
        }),
      ]).then(([results]) => {
        if (requestId === searchRequestId.current) setSearchResults(results.slice(0, 8));
      }).catch((cause: unknown) => {
        if (requestId === searchRequestId.current) { setSearchResults([]); setSearchError(cause instanceof Error ? cause.message : "Unable to search tasks."); }
      }).finally(() => { if (requestId === searchRequestId.current) setSearchLoading(false); });
    }, 250);
    return () => { window.clearTimeout(timer); searchRequestId.current += 1; };
  }, [searchValue, selectedOrganization?.id, searchRetry]);
  useEffect(() => {
    const requestId = ++activityRequestId.current;
    if (!activityOpen || !selectedOrganization) { setActivityLoading(false); return () => { activityRequestId.current += 1; }; }
    setActivityLoading(true); setActivityError(null); setActivityItems([]);
    organizationApi.dashboard(selectedOrganization.id).then((data) => { if (requestId === activityRequestId.current) setActivityItems(data.activity); })
      .catch((cause: unknown) => { if (requestId === activityRequestId.current) setActivityError(cause instanceof Error ? cause.message : "Unable to load recent activity."); })
      .finally(() => { if (requestId === activityRequestId.current) setActivityLoading(false); });
    return () => { activityRequestId.current += 1; };
  }, [activityOpen, selectedOrganization?.id, activityRetry]);

  const logout = async () => {
    setLogoutError(null);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "Unable to log out. Please try again.");
    }
  };

  return (
    <div className="workspace-shell">
      {mobileNavOpen && <button className="workspace-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`workspace-sidebar${mobileNavOpen ? " workspace-sidebar--open" : ""}`} aria-label="Workspace navigation">
        <a className="workspace-brand" href="/dashboard" aria-label="Orbitly dashboard">
          <img src={icons.dashboard} width="28" height="28" alt="" />
          <span>orbitly</span>
        </a>

        <div className="workspace-picker" ref={organizationPickerRef} onKeyDown={organizationMenuKeyDown}>
          <button className="workspace-picker-trigger" ref={organizationTriggerRef} type="button" aria-haspopup="listbox" aria-expanded={organizationMenuOpen} aria-controls="workspace-organization-options" onClick={openOrganizationMenu}>
            <span className="workspace-monogram">{selectedOrganization?.name.slice(0, 1).toUpperCase() ?? "—"}</span>
            <span className="workspace-picker-copy">
              <span className="workspace-eyebrow">WORKSPACE</span>
              <span className="workspace-picker-name">{organizationsLoading ? "Loading organizations…" : organizationsError ? "Organizations unavailable" : selectedOrganization?.name ?? (organizations.length ? "Select an organization" : "No organization yet")}</span>
              {selectedOrganization && <small className="workspace-picker-role">{selectedOrganization.role.replace("_", " ")}</small>}
            </span>
            <img className="workspace-chevron" src={icons.chevrons} alt="" />
          </button>
          {organizationsError && <button className="workspace-picker-retry" type="button" onClick={() => void loadOrganizations()}>Retry organizations</button>}
          {organizationMenuOpen && organizationMenuPosition && <div id="workspace-organization-options" className="workspace-picker-menu" role="listbox" aria-label="Organizations" style={organizationMenuPosition}>
            {organizationsLoading ? <p role="status">Loading organizations…</p>
              : organizationsError ? <p role="alert">Organizations could not be loaded. Use Retry to try again.</p>
                : organizations.length ? organizations.map((organization, index) => <button key={organization.id} ref={(element) => { if (element) organizationOptionRefs.current[index] = element; }} type="button" role="option" aria-selected={selectedOrganization?.id === organization.id} onClick={() => selectOrganization(organization.id)}>
                  <span className="workspace-picker-option-monogram">{organization.name.slice(0, 1).toUpperCase()}</span><span className="workspace-picker-option-copy"><strong>{organization.name}</strong><small>{organization.role.replace("_", " ")}</small></span>{selectedOrganization?.id === organization.id && <span className="workspace-picker-check" aria-label="Selected">✓</span>}
                </button>)
                  : <p>No organizations are available to your account.</p>}
          </div>}
        </div>

        <nav className="workspace-nav">
          <span className="workspace-eyebrow workspace-nav-heading">WORKSPACE</span>
          <NavLink to="/dashboard" className={({ isActive }) => `workspace-nav-item${isActive ? " is-active" : ""}`} onClick={() => setMobileNavOpen(false)}>
            <img src={icons.overview} width="24" height="24" alt="" />
            <span>Dashboard</span>
            <img className="workspace-active-indicator" src={icons.active} width="6" height="6" alt="" />
          </NavLink>
          {navigation.map((item) => item.to ? (
            <NavLink to={item.to} key={item.label} className={({ isActive }) => `workspace-nav-item${isActive ? " is-active" : ""}`} onClick={() => setMobileNavOpen(false)}>
              <img src={item.icon} width="24" height="24" alt="" /><span>{item.label}</span>
            </NavLink>
          ) : <button className="workspace-nav-item workspace-nav-item--disabled" key={item.label} type="button" disabled title={`${item.label} is not available yet`}><img src={item.icon} width="24" height="24" alt="" /><span>{item.label}</span></button>)}
        </nav>

        <div className="workspace-sidebar-spacer" />
        <div className="workspace-plan-card">
          <div><strong>{selectedOrganization?.name ?? "No organization yet"}</strong><span>—</span></div>
          <p>One team. Everything in sync.</p>
        </div>
        <div className="workspace-profile-wrap">
          <button className="workspace-profile" type="button" aria-expanded={profileOpen} onClick={() => setProfileOpen((open) => !open)}>
            <span className="workspace-avatar">{user ? initials(user.name) : "U"}</span>
            <span className="workspace-profile-copy"><strong>{user?.name ?? "Account"}</strong><small>{selectedOrganization?.role.replace("_", " ") ?? ""}</small></span>
            <img src={icons.chevrons} width="16" height="16" alt="" />
          </button>
          {profileOpen && <div className="workspace-profile-menu"><span>{user?.email}</span><button type="button" onClick={() => void logout()}>Log out</button></div>}
        </div>
      </aside>

      <div className="workspace-main">
        <header className="workspace-topbar">
          <button className="workspace-mobile-toggle" type="button" aria-label="Open navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)}>
            <span /><span /><span />
          </button>
          <div className="workspace-breadcrumb"><span>Workspace</span><img src={new URL("../assets/dashboard/chevron-right.svg", import.meta.url).href} width="14" height="14" alt="" /><strong>{sectionTitle}</strong></div>
          <div className="workspace-tools">
            <div className="workspace-search-wrap" ref={searchRef}>
              <label className="workspace-search"><img src={icons.search} width="18" height="18" alt="" /><input aria-label="Search tasks" placeholder="Search tasks…" value={searchValue} disabled={!selectedOrganization} onFocus={() => setSearchOpen(true)} onChange={(event) => { setSearchValue(event.target.value); setSearchOpen(true); }} onKeyDown={(event) => { if (event.key === "Escape") setSearchOpen(false); if (event.key === "ArrowDown" && searchResults.length) { event.preventDefault(); searchRef.current?.querySelector<HTMLAnchorElement>(".workspace-search-results a")?.focus(); } }} /></label>
              {searchOpen && searchValue.trim().length >= 2 && <div className="workspace-search-results" role="region" aria-label="Task search results">
                {searchLoading ? <p role="status">Searching tasks…</p> : searchError ? <div role="alert"><p>{searchError}</p><button type="button" onClick={() => setSearchRetry((value) => value + 1)}>Retry search</button></div> : searchResults.length ? <ul>{searchResults.map(({ task, project }) => <li key={`${project.id}:${task.id}`}><Link to={`/organizations/${encodeURIComponent(selectedOrganization!.id)}/projects/${encodeURIComponent(project.id)}/tasks/${encodeURIComponent(task.id)}`} onClick={() => { setSearchOpen(false); setSearchValue(""); }}><strong>{task.title}</strong><span>{project.name} · {task.status.replace("_", " ")}</span></Link></li>)}</ul> : <p>No matching tasks found in {selectedOrganization?.name}.</p>}
              </div>}
            </div>
            <div className="workspace-activity-wrap" ref={activityRef}>
              <button className="workspace-notifications" type="button" aria-label="Recent activity" aria-expanded={activityOpen} aria-haspopup="dialog" onClick={() => setActivityOpen((open) => !open)}><img src={icons.notification} width="40" height="40" alt="" /></button>
              {activityOpen && <section className="workspace-activity-popover" role="dialog" aria-label="Recent organization activity">
                <header><strong>Recent activity</strong><button type="button" className="dashboard-popover-close" aria-label="Close recent activity" onClick={() => setActivityOpen(false)}>×</button></header>
                {!selectedOrganization ? <p>Select an organization to see activity.</p> : activityLoading ? <p role="status">Loading activity…</p> : activityError ? <div role="alert"><p>{activityError}</p><button type="button" onClick={() => setActivityRetry((value) => value + 1)}>Retry</button></div> : activityItems.length ? <ul>{activityItems.slice(0, 6).map((item) => {
                  const resource = item.task ? `Task: ${item.task.title}` : item.project ? `Project: ${item.project.name}` : selectedOrganization.name;
                  const label = item.action.toLowerCase().replaceAll("_", " ");
                  const href = item.task ? `/organizations/${encodeURIComponent(selectedOrganization.id)}/projects/${encodeURIComponent(item.task.projectId)}/tasks/${encodeURIComponent(item.task.id)}` : item.project ? `/organizations/${encodeURIComponent(selectedOrganization.id)}/projects/${encodeURIComponent(item.project.id)}` : null;
                  const entry = <><strong>{item.actor?.name ?? "A member"}</strong><span>{label}</span><small>{resource} · {new Date(item.createdAt).toLocaleString()}</small></>;
                  return <li key={item.id}>{href ? <Link to={href} onClick={() => setActivityOpen(false)}>{entry}</Link> : <div>{entry}</div>}</li>;
                })}</ul> : <p>No recent activity in this organization.</p>}
              </section>}
            </div>
            <span className="workspace-avatar workspace-avatar--top" aria-label={user?.name}>{user ? initials(user.name) : "U"}</span>
          </div>
        </header>
        <main className="workspace-content">
          {selectionNotice && <p className="workspace-context-notice" role="status">{selectionNotice}</p>}
          {typeof children === "function" ? children(selectedOrganization) : children}
        </main>
      </div>
      {logoutError && <div className="workspace-toast" role="alert">{logoutError}</div>}
    </div>
  );
}
