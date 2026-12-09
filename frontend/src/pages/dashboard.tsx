import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../state/auth-context";
import { Link } from "react-router-dom";
import { organizationApi, type DashboardData, type Organization, type Project } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";
import metricTasks from "../assets/dashboard/metric-tasks.svg";
import metricCalendar from "../assets/dashboard/metric-calendar.svg";
import metricOverdue from "../assets/dashboard/metric-overdue.svg";
import metricBlocked from "../assets/dashboard/metric-blocked.svg";

const metricCards = [
  { label: "Open Tasks", icon: metricTasks, tone: "blue" },
  { label: "Due This Week", icon: metricCalendar, tone: "blue" },
  { label: "Overdue", icon: metricOverdue, tone: "red" },
  { label: "Blocked", icon: metricBlocked, tone: "amber" },
];

const activityActionLabels: Record<string, string> = {
  PROJECT_CREATED: "created a project",
  PROJECT_UPDATED: "updated a project",
  PROJECT_ARCHIVED: "archived a project",
  PROJECT_RESTORED: "restored a project",
  PROJECT_MEMBER_ADDED: "added a project member",
  PROJECT_MEMBER_REMOVED: "removed a project member",
  TASK_CREATED: "created a task",
  TASK_UPDATED: "updated a task",
  TASK_STATUS_CHANGED: "changed task status",
  TASK_ASSIGNED: "assigned a task",
  TASK_UNASSIGNED: "removed a task assignment",
  INVITATION_CREATED: "created an invitation",
  INVITATION_ACCEPTED: "accepted an invitation",
  INVITATION_REVOKED: "revoked an invitation",
  DEPARTMENT_CREATED: "created a department",
  DEPARTMENT_UPDATED: "updated a department",
  DEPARTMENT_DELETED: "deleted a department",
  DEPARTMENT_MEMBER_ADDED: "assigned a member to a department",
  DEPARTMENT_MEMBER_REMOVED: "removed a member from a department",
};

function activityActionLabel(action: string) {
  return activityActionLabels[action] ?? action.toLowerCase().replaceAll("_", " ");
}

function NotConnected({ children }: { children: string }) {
  return <div className="dashboard-empty"><span className="dashboard-empty-mark" aria-hidden="true">—</span><p>{children}</p></div>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [projectsState, setProjectsState] = useState<{ organizationId: string; value: Project[] } | null>(null);
  const [dashboardState, setDashboardState] = useState<{ organizationId: string; rangeKey: string; value: DashboardData } | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardErrorState, setDashboardErrorState] = useState<{ organizationId: string; rangeKey: string; message: string } | null>(null);
  const [dashboardRetry, setDashboardRetry] = useState(0);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsErrorState, setProjectsErrorState] = useState<{ organizationId: string; message: string } | null>(null);
  const [organizationName, setOrganizationName] = useState("");
  const [organizationError, setOrganizationError] = useState<string | null>(null);
  const [organizationNotice, setOrganizationNotice] = useState<string | null>(null);
  const [creatingOrganization, setCreatingOrganization] = useState(false);
  const [reloadOrganizations, setReloadOrganizations] = useState<((selectId?: string) => Promise<boolean>) | null>(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [appliedRange, setAppliedRange] = useState<{ from?: string; to?: string } | null>(null);
  const [dateRangeError, setDateRangeError] = useState<string | null>(null);
  const [taskProjectPickerOpen, setTaskProjectPickerOpen] = useState(false);
  const controlsRef = useRef<HTMLDivElement>(null);
  const projectsRequestId = useRef(0);
  const dashboardRequestId = useRef(0);
  const projects = projectsState && projectsState.organizationId === organization?.id ? projectsState.value : [];
  const rangeKey = `${appliedRange?.from ?? ""}|${appliedRange?.to ?? ""}`;
  const dashboardData = dashboardState && dashboardState.organizationId === organization?.id && dashboardState.rangeKey === rangeKey ? dashboardState.value : null;
  const projectsError = projectsErrorState && projectsErrorState.organizationId === organization?.id ? projectsErrorState.message : null;
  const dashboardError = dashboardErrorState && dashboardErrorState.organizationId === organization?.id && dashboardErrorState.rangeKey === rangeKey ? dashboardErrorState.message : null;
  const employee = organization?.role === "EMPLOYEE";
  const loadProjects = useCallback(async () => {
    const requestId = ++projectsRequestId.current;
    const organizationId = organization?.id;
    if (!organizationId) { setProjectsState(null); setProjectsLoading(false); setProjectsErrorState(null); return; }
    setProjectsLoading(true);
    setProjectsErrorState(null);
    try {
      const result = await organizationApi.listProjects(organizationId);
      if (requestId === projectsRequestId.current) setProjectsState({ organizationId, value: result });
    } catch (error) {
      if (requestId === projectsRequestId.current) {
        setProjectsState(null);
        setProjectsErrorState({ organizationId, message: error instanceof Error ? error.message : "Unable to load projects." });
      }
    } finally {
      if (requestId === projectsRequestId.current) setProjectsLoading(false);
    }
  }, [organization?.id]);
  useEffect(() => {
    void loadProjects();
    return () => { projectsRequestId.current += 1; };
  }, [loadProjects]);
  useEffect(() => {
    const requestId = ++dashboardRequestId.current;
    const organizationId = organization?.id;
    if (!organizationId) { setDashboardState(null); setDashboardLoading(false); setDashboardErrorState(null); return () => { dashboardRequestId.current += 1; }; }
    setDashboardLoading(true); setDashboardErrorState(null);
    organizationApi.dashboard(organizationId, appliedRange ?? undefined).then((data) => { if (requestId === dashboardRequestId.current) setDashboardState({ organizationId, rangeKey, value: data }); })
      .catch((error: unknown) => { if (requestId === dashboardRequestId.current) { setDashboardState(null); setDashboardErrorState({ organizationId, rangeKey, message: error instanceof Error ? error.message : "Unable to load dashboard data." }); } })
      .finally(() => { if (requestId === dashboardRequestId.current) setDashboardLoading(false); });
    return () => { dashboardRequestId.current += 1; };
  }, [organization?.id, dashboardRetry, appliedRange?.from, appliedRange?.to]);
  const recentProjects = useMemo(() => [...projects].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 5), [projects]);
  const counts = useMemo(() => ({ total: projects.length, active: projects.filter((p) => p.status === "ACTIVE").length, completed: projects.filter((p) => p.status === "COMPLETED").length, archived: projects.filter((p) => p.status === "ARCHIVED").length }), [projects]);
  const firstName = user?.name.trim().split(/\s+/)[0] ?? "there";
  const captureOrganizationReloader = useCallback((reload: (selectId?: string) => Promise<boolean>) => {
    setReloadOrganizations(() => reload);
  }, []);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (controlsRef.current && !controlsRef.current.contains(event.target as Node)) {
        setDatePickerOpen(false);
        setTaskProjectPickerOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setDatePickerOpen(false); setTaskProjectPickerOpen(false); }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, []);
  const activeProjects = projects.filter((project) => project.status === "ACTIVE");
  const applyDateRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draftFrom && draftTo && draftFrom > draftTo) { setDateRangeError("Start date must be on or before end date."); return; }
    setDateRangeError(null);
    setAppliedRange(draftFrom || draftTo ? { ...(draftFrom ? { from: draftFrom } : {}), ...(draftTo ? { to: draftTo } : {}) } : null);
    setDatePickerOpen(false);
  };
  const clearDateRange = () => { setDraftFrom(""); setDraftTo(""); setAppliedRange(null); setDateRangeError(null); setDatePickerOpen(false); };

  return (
    <WorkspaceLayout onOrganizationChange={setOrganization} onOrganizationsChange={captureOrganizationReloader}>
      <div className="dashboard-overview">
        <section className="dashboard-heading">
          <div><h1>Welcome back, {firstName}</h1><p>Here’s an overview of your workspace.</p></div>
          <div className="dashboard-heading-actions" ref={controlsRef}>
            <div className="dashboard-control-wrap">
              <button className="dashboard-date-button" type="button" aria-expanded={datePickerOpen} aria-haspopup="dialog" onClick={() => { setDatePickerOpen((open) => !open); setDraftFrom(appliedRange?.from ?? ""); setDraftTo(appliedRange?.to ?? ""); setDateRangeError(null); }}>
                {appliedRange ? `${appliedRange.from ?? "Any date"} – ${appliedRange.to ?? "Any date"}` : "Date range"}
              </button>
              {datePickerOpen && <form className="dashboard-date-popover" role="dialog" aria-label="Filter by task due date" onSubmit={applyDateRange}>
                <strong>Task due date range</strong>
                <label>From<input type="date" autoFocus value={draftFrom} onChange={(event) => setDraftFrom(event.target.value)} /></label>
                <label>Through<input type="date" value={draftTo} onChange={(event) => setDraftTo(event.target.value)} /></label>
                {dateRangeError && <p role="alert">{dateRangeError}</p>}
                <div><button className="secondary-button" type="button" onClick={clearDateRange}>Clear</button><button className="dashboard-create-button" type="submit">Apply</button></div>
              </form>}
            </div>
            {(organization?.role === "ADMIN" || organization?.role === "TEAM_LEAD") && <div className="dashboard-control-wrap">
              <button className="dashboard-create-button" type="button" aria-expanded={taskProjectPickerOpen} aria-haspopup="dialog" disabled={!organization} onClick={() => setTaskProjectPickerOpen((open) => !open)}>+ Create Task</button>
              {taskProjectPickerOpen && <section className="dashboard-task-picker" role="dialog" aria-label="Choose a project for your task">
                <header><strong>Create a task</strong><button className="dashboard-popover-close" type="button" aria-label="Close project picker" onClick={() => setTaskProjectPickerOpen(false)}>×</button></header>
                {projectsLoading ? <p role="status">Loading active projects…</p>
                  : projectsError ? <div role="alert"><p>{projectsError}</p><button type="button" onClick={() => void loadProjects()}>Retry</button></div>
                    : activeProjects.length ? <ul>{activeProjects.map((project) => <li key={project.id}><Link to={`/organizations/${encodeURIComponent(organization!.id)}/projects/${encodeURIComponent(project.id)}`} state={{ openTaskCreator: true }} onClick={() => setTaskProjectPickerOpen(false)}>{project.name}<span>Open task form →</span></Link></li>)}</ul>
                      : <div className="dashboard-empty"><p>No active projects are available. Create or activate a project before adding tasks.</p><Link to="/projects" onClick={() => setTaskProjectPickerOpen(false)}>Go to Projects</Link></div>}
              </section>}
            </div>}
          </div>
        </section>

        <section className="dashboard-metrics" aria-label="Task metrics">
          {metricCards.map((card) => (
            <article className="dashboard-metric-card" key={card.label}>
              <div className="dashboard-card-topline"><h2>{card.label === "Due This Week" && appliedRange ? "Due in Range" : card.label}</h2><span className={`dashboard-metric-icon tone-${card.tone}`}><img src={card.icon} alt="" /></span></div>
              <strong className="dashboard-metric-value">{dashboardData ? (card.label === "Open Tasks" ? dashboardData.tasks.total - dashboardData.tasks.byStatus.DONE : card.label === "Due This Week" ? dashboardData.tasks.upcomingCount : card.label === "Overdue" ? dashboardData.tasks.overdue : "—") : "—"}</strong>
              <p>{card.label === "Blocked" ? "Blocked task totals are not included in this summary." : appliedRange ? "Tasks due within the selected range" : "In the selected organization"}</p>
            </article>
          ))}
        </section>

        <section className="dashboard-primary-grid">
          <article className="dashboard-panel dashboard-tasks-panel">
            <header className="dashboard-panel-header"><h2>My Tasks</h2><span className="dashboard-assigned-chip">Assigned to you</span><Link to="/my-tasks">View all tasks <span aria-hidden="true">→</span></Link></header>
            {dashboardLoading ? <div className="dashboard-empty" role="status">Loading task summary…</div> : dashboardError ? <div className="dashboard-empty" role="alert"><p>{dashboardError}</p><button type="button" onClick={() => setDashboardRetry((value) => value + 1)}>Retry</button></div> : !dashboardData || dashboardData.tasks.assignedToMe === 0 ? <NotConnected>No tasks assigned to you in this organization.</NotConnected> : <div className="dashboard-project-counts"><div className="dashboard-project-stat"><dt>Assigned to you</dt><dd>{dashboardData.tasks.assignedToMe}</dd></div>{Object.entries(dashboardData.tasks.byStatus).map(([status, count]) => <div className="dashboard-project-stat" key={status}><dt>{status.replace("_", " ")}</dt><dd>{count}</dd></div>)}</div>}
            {dashboardData && <section className="dashboard-upcoming-list"><header><h3>Upcoming deadlines</h3><span>{appliedRange ? "Within selected range" : "Next 7 days"}</span></header>
              {dashboardLoading ? <p role="status">Loading deadlines…</p> : dashboardError ? <p role="alert">Deadlines are unavailable. Retry dashboard data above.</p> : dashboardData.tasks.upcoming.length ? <ul>{dashboardData.tasks.upcoming.map((task) => <li key={task.id}><Link to={`/organizations/${encodeURIComponent(organization!.id)}/projects/${encodeURIComponent(task.projectId)}/tasks/${encodeURIComponent(task.id)}`}><strong>{task.title}</strong><span>{task.project.name} · {new Date(task.dueDate).toLocaleDateString()}</span></Link></li>)}</ul> : <p>No upcoming tasks in this range.</p>}
            </section>}
          </article>
          <article className="dashboard-panel dashboard-projects-panel">
            <header className="dashboard-panel-header"><h2>Projects</h2><span>{employee ? "Projects visible to you" : "Project summary"}</span></header>
            {projectsLoading ? <div className="dashboard-empty" role="status">Loading projects…</div> : projectsError ? <div className="dashboard-empty" role="alert"><p>{projectsError}</p><button type="button" onClick={() => void loadProjects()}>Retry</button></div> : !organization ? <NotConnected>No organization selected.</NotConnected> : projects.length === 0 ? <NotConnected>No projects in this organization yet.</NotConnected> : <>
              <dl className="dashboard-project-counts" aria-label="Project statistics">
                <div className="dashboard-project-stat"><dt>Total</dt><dd>{counts.total}</dd></div>
                <div className="dashboard-project-stat"><dt>Active</dt><dd>{counts.active}</dd></div>
                <div className="dashboard-project-stat"><dt>Completed</dt><dd>{counts.completed}</dd></div>
                <div className="dashboard-project-stat"><dt>Archived</dt><dd>{counts.archived}</dd></div>
              </dl>
              <h3 className="dashboard-project-section-title">Recent projects</h3>
              <ul className="dashboard-project-list">{recentProjects.map((project) => <li className="dashboard-project-row" key={project.id}>
                <strong className="dashboard-project-name">{project.name}</strong>
                <div className="dashboard-project-meta">
                  {project.dueDate && <time className="dashboard-project-due" dateTime={project.dueDate}>Due {new Date(project.dueDate).toLocaleDateString()}</time>}
                  <span className={`dashboard-project-status status-${project.status.toLowerCase()}`}>{project.status.replace("_", " ")}</span>
                </div>
              </li>)}</ul>
            </>}
          </article>
        </section>

        {!organization && <section className="dashboard-panel dashboard-organization-create">
          <h2>Create your organization</h2>
          <p>Set up a workspace to start organizing projects with your team.</p>
          <form onSubmit={async (event) => {
            event.preventDefault();
            const name = organizationName.trim();
            if (name.length < 2 || name.length > 80) { setOrganizationError("Enter an organization name between 2 and 80 characters."); return; }
            setCreatingOrganization(true); setOrganizationError(null); setOrganizationNotice(null);
            try {
              const created = await organizationApi.create(name);
              setOrganizationName("");
              setOrganizationNotice(`${created.name} was created successfully.`);
              if (reloadOrganizations) {
                const refreshed = await reloadOrganizations(created.id);
                if (!refreshed) setOrganizationError("Organization created successfully, but the workspace list could not refresh. Retry to select it.");
              } else {
                setOrganizationError("Organization created, but the workspace list is not ready to refresh. Use Retry to load it.");
              }
            } catch (error) { setOrganizationError(error instanceof Error ? error.message : "Unable to create organization."); }
            finally { setCreatingOrganization(false); }
          }}>
            <label htmlFor="organization-name">Organization name</label>
            <input id="organization-name" value={organizationName} maxLength={80} onChange={(event) => setOrganizationName(event.target.value)} placeholder="e.g. Acme Studio" disabled={creatingOrganization} />
            {organizationError && <p role="alert">{organizationError}</p>}
            {organizationNotice && <p role="status">{organizationNotice}</p>}
            {organizationError?.startsWith("Organization created") && <button type="button" onClick={() => void reloadOrganizations?.()}>Refresh organizations</button>}
            <button type="submit" disabled={creatingOrganization}>{creatingOrganization ? "Creating…" : "Create Organization"}</button>
          </form>
        </section>}

        <section className="dashboard-secondary-grid">
          <article className="dashboard-panel dashboard-activity-panel">
            <header className="dashboard-panel-header"><h2>Recent Activity</h2><button type="button" disabled>View all <span aria-hidden="true">→</span></button></header>
            {dashboardLoading ? <div className="dashboard-empty" role="status">Loading activity…</div> : dashboardError ? <div className="dashboard-empty" role="alert"><p>{dashboardError}</p><button type="button" onClick={() => setDashboardRetry((value) => value + 1)}>Retry</button></div> : !dashboardData?.activity.length ? <NotConnected>No recent activity in this organization.</NotConnected> : <ul className="dashboard-project-list dashboard-activity-list">{dashboardData.activity.map((item) => {
              const activityDetails = typeof item.details === "object" && item.details !== null ? item.details as Record<string, unknown> : {};
              const departmentName = typeof activityDetails.name === "string" ? activityDetails.name : typeof activityDetails.departmentName === "string" ? activityDetails.departmentName : null;
              const resource = item.task
                ? `Task: ${item.task.title}${item.project ? ` · Project: ${item.project.name}` : ""}`
                : item.project
                  ? `Project: ${item.project.name}`
                  : item.action.startsWith("DEPARTMENT_") && departmentName
                    ? `Department: ${departmentName}`
                    : `Organization: ${organization?.name ?? "Current organization"}`;
              const occurredAt = new Date(item.createdAt);
              return <li className="dashboard-activity-row" key={item.id}>
                <div className="dashboard-activity-content">
                  <p className="dashboard-activity-heading"><strong>{item.actor?.name ?? "A member"}</strong><span>{activityActionLabel(item.action)}</span></p>
                  <p className="dashboard-activity-resource">{resource}</p>
                </div>
                <time className="dashboard-activity-time" dateTime={item.createdAt} title={occurredAt.toLocaleString()}>
                  {occurredAt.toLocaleDateString()} {occurredAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                </time>
              </li>;
            })}</ul>}
          </article>
          <article className="dashboard-panel dashboard-workload-panel">
            <header className="dashboard-panel-header"><h2>{employee ? "My Workload" : "Team Workload"}</h2><span className="dashboard-assigned-chip">{employee ? "Your visible assignments" : "Organization projects"}</span></header>
            {dashboardLoading ? <div className="dashboard-empty" role="status">Loading workload…</div>
              : dashboardError ? <div className="dashboard-empty" role="alert"><p>{dashboardError}</p><button type="button" onClick={() => setDashboardRetry((value) => value + 1)}>Retry</button></div>
                : !dashboardData || dashboardData.workload.every((member) => member.assignedTasks === 0) ? <NotConnected>There are no assigned tasks in this organization yet.</NotConnected>
                  : <div className="dashboard-workload-list">{dashboardData.workload.filter((member) => member.assignedTasks > 0).map((member) => <article key={member.membershipId}>
                    <header><strong>{member.memberName}</strong><span>{member.role.replace("_", " ")}</span></header>
                    <dl><div><dt>Assigned</dt><dd>{member.assignedTasks}</dd></div><div><dt>In progress</dt><dd>{member.inProgressTasks}</dd></div><div><dt>Overdue</dt><dd>{member.overdueTasks}</dd></div><div><dt>Completed</dt><dd>{member.completedTasks}</dd></div></dl>
                  </article>)}</div>}
          </article>
        </section>
      </div>
    </WorkspaceLayout>
  );
}
