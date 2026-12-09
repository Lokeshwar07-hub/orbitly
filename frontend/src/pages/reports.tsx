import { useEffect, useState } from "react";
import { organizationApi, type Organization, type OrganizationReports } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";
import "../dashboard.css";

function ReportsContent({ organization }: { organization: Organization | null }) {
  const [reports, setReports] = useState<OrganizationReports | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let current = true;
    if (!organization) { setReports(null); setError(null); setLoading(false); return; }
    setReports(null); setError(null); setLoading(true);
    organizationApi.reports(organization.id).then((data) => { if (current) setReports(data); })
      .catch((cause: unknown) => { if (current) setError(cause instanceof Error ? cause.message : "Unable to load reports."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [organization?.id, retry]);
  const fmt = (value: number) => new Intl.NumberFormat().format(value);
  return <div className="dashboard-overview projects-overview">
    <header className="dashboard-heading"><div><h1>Reports</h1><p>{organization ? `Current workload and project progress in ${organization.name}` : "Select an organization to view reports."}</p></div></header>
    {!organization ? <section className="dashboard-panel projects-state"><h2>No organization selected</h2></section>
      : loading ? <section className="dashboard-panel projects-state" role="status">Loading reports…</section>
        : error ? <section className="dashboard-panel projects-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></section>
          : reports ? <>
            <section className="dashboard-metrics reports-metrics" aria-label="Organization metrics">
              <article className="dashboard-metric-card"><h2>Projects</h2><strong className="dashboard-metric-value">{fmt(reports.projects.total)}</strong><p>{fmt(reports.projects.byStatus.ACTIVE)} active · {fmt(reports.projects.byStatus.COMPLETED)} completed · {fmt(reports.projects.byStatus.ARCHIVED)} archived</p></article>
              <article className="dashboard-metric-card"><h2>Tasks</h2><strong className="dashboard-metric-value">{fmt(reports.tasks.total)}</strong><p>{fmt(reports.tasks.byStatus.DONE)} completed · {reports.tasks.completionRate}% completion</p></article>
              <article className="dashboard-metric-card"><h2>Overdue tasks</h2><strong className="dashboard-metric-value">{fmt(reports.tasks.overdue)}</strong><p>Open tasks past their due date</p></article>
              <article className="dashboard-metric-card"><h2>Team members</h2><strong className="dashboard-metric-value">{fmt(reports.workload.length)}</strong><p>{organization.role === "EMPLOYEE" ? "Your visible workload" : "Organization workload"}</p></article>
            </section>
            <section className="dashboard-panel reports-status-panel"><header className="project-tasks-header"><h2>Task status</h2><span>Current snapshot</span></header><div className="report-status-grid">{Object.entries(reports.tasks.byStatus).map(([status, count]) => <div className="dashboard-project-stat" key={status}><dt>{status.replace("_", " ")}</dt><dd>{fmt(count)}</dd></div>)}</div><p className="reports-note">{reports.reportingNote}</p></section>
            <section className="dashboard-panel reports-progress-panel"><header className="project-tasks-header"><h2>Project progress</h2><span>Based on visible tasks</span></header>
              {reports.projects.progress.length ? <div className="reports-table-wrap"><table className="reports-table"><thead><tr><th>Project</th><th>Status</th><th>Tasks</th><th>Completed</th><th>Progress</th></tr></thead><tbody>{reports.projects.progress.map((project) => <tr key={project.id}><td>{project.name}</td><td>{project.status.replace("_", " ")}</td><td>{fmt(project.totalTasks)}</td><td>{fmt(project.completedTasks)}</td><td><div className="report-progress"><span>{project.completionRate}%</span><span className="report-progress-track"><span style={{ width: `${project.completionRate}%` }} /></span></div></td></tr>)}</tbody></table></div> : <p className="project-tasks-state">No projects are available for reporting.</p>}
            </section>
            <section className="dashboard-panel reports-workload-panel"><header className="project-tasks-header"><h2>{organization.role === "EMPLOYEE" ? "My workload" : "Team workload"}</h2><span>Open assigned tasks</span></header>
              {reports.workload.length ? <div className="reports-table-wrap"><table className="reports-table"><thead><tr>{organization.role !== "EMPLOYEE" && <th>Member</th>}<th>Role</th><th>Assigned</th><th>Open</th><th>Overdue</th></tr></thead><tbody>{reports.workload.map((member) => <tr key={member.membershipId}>{organization.role !== "EMPLOYEE" && <td>{member.memberName}{member.departmentName ? <small>{member.departmentName}</small> : null}</td>}<td>{member.role.replace("_", " ")}</td><td>{fmt(member.assignedTasks)}</td><td>{fmt(member.openTasks)}</td><td>{fmt(member.overdueTasks)}</td></tr>)}</tbody></table></div> : <p className="project-tasks-state">No assigned tasks to report.</p>}
            </section>
          </> : <section className="dashboard-panel projects-state"><h2>No report data</h2></section>}
  </div>;
}

export function ReportsPage() {
  return <WorkspaceLayout>{(organization) => <ReportsContent key={organization?.id ?? "no-org"} organization={organization} />}</WorkspaceLayout>;
}
