import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { organizationApi, projectApi, type Organization, type Project } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function dateInputToIsoDateTime(value: string): string | undefined {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return undefined;
  return date.toISOString();
}

function ProjectList({ organization, registerRefresh }: { organization: Organization | null; registerRefresh: (refresh: () => Promise<boolean>) => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  const refresh = useCallback(async () => {
    if (!organization) return false;
    setLoading(true); setError(null);
    try { const items = await organizationApi.listProjects(organization.id); setProjects(items); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load projects."); return false; }
    finally { setLoading(false); }
  }, [organization?.id]);
  useEffect(() => { registerRefresh(refresh); }, [refresh, registerRefresh]);
  useEffect(() => {
    let current = true;
    if (!organization) { setProjects([]); setLoading(false); setError(null); return; }
    setProjects([]); setLoading(true); setError(null);
    organizationApi.listProjects(organization.id).then((items) => { if (current) setProjects(items); })
      .catch((cause: unknown) => { if (current) setError(cause instanceof Error ? cause.message : "Unable to load projects."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [organization?.id, retry]);

  if (!organization) return <section className="dashboard-panel projects-state"><h2>No organization selected</h2><p>Create or select an organization to view its projects.</p></section>;
  if (loading) return <section className="dashboard-panel projects-state" role="status">Loading projects…</section>;
  if (error) return <section className="dashboard-panel projects-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></section>;
  if (!projects.length) return <section className="dashboard-panel projects-state"><h2>No projects yet</h2><p>This organization does not have any projects available to you.</p></section>;

  return <div className="projects-list" aria-label="Projects">
    {projects.map((project) => <Link className="dashboard-panel project-card project-card-link" to={`/organizations/${organization.id}/projects/${project.id}`} key={project.id}>
      <div className="project-card-heading"><div><h2>{project.name}</h2><p>{project.description?.trim() || "No description provided."}</p></div><span className={`dashboard-project-status status-${project.status.toLowerCase()}`}>{project.status.replace("_", " ")}</span></div>
      <div className="project-card-dates">
        {formatDate(project.startDate) && <span><strong>Start</strong>{formatDate(project.startDate)}</span>}
        {formatDate(project.dueDate) && <span><strong>Due</strong>{formatDate(project.dueDate)}</span>}
        {formatDate(project.createdAt) && <span><strong>Created</strong>{formatDate(project.createdAt)}</span>}
      </div>
    </Link>)}
  </div>;
}

export function ProjectsPage() {
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [refreshList, setRefreshList] = useState<(() => Promise<boolean>) | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const captureRefresh = useCallback((fn: () => Promise<boolean>) => setRefreshList(() => fn), []);
  const canCreate = organization?.role === "ADMIN" || organization?.role === "TEAM_LEAD";
  useEffect(() => { setFormOpen(false); setFormError(null); setNotice(null); }, [organization?.id]);
  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const selected = organization;
    const trimmedName = name.trim();
    if (!selected || submittingRef.current) return;
    if (!trimmedName || trimmedName.length > 150) { setFormError("Project name is required and must be 150 characters or fewer."); return; }
    if (description.length > 5000) { setFormError("Description must be 5000 characters or fewer."); return; }
    const isoStartDate = dateInputToIsoDateTime(startDate);
    const isoDueDate = dateInputToIsoDateTime(dueDate);
    if ((startDate && !isoStartDate) || (dueDate && !isoDueDate)) { setFormError("Enter valid start and due dates."); return; }
    if (startDate && dueDate && startDate > dueDate) { setFormError("Start date must be on or before the due date."); return; }
    submittingRef.current = true;
    setSubmitting(true); setFormError(null); setNotice(null);
    try {
      const created = await projectApi.create(selected.id, { name: trimmedName, description: description || undefined, startDate: isoStartDate, dueDate: isoDueDate });
      setFormOpen(false); setName(""); setDescription(""); setStartDate(""); setDueDate("");
      setNotice(`“${created.name}” was created.`);
      if (organization?.id !== selected.id) return;
      if (refreshList && !(await refreshList())) setNotice(`“${created.name}” was created, but the project list could not refresh. Retry the list to see it.`);
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : "Unable to create project."); }
    finally { submittingRef.current = false; setSubmitting(false); }
  };
  return <WorkspaceLayout onOrganizationChange={setOrganization}>{(selectedOrganization) => <div className="dashboard-overview projects-overview">
    <header className="dashboard-heading"><div><h1>Projects</h1><p>{selectedOrganization ? `Projects in ${selectedOrganization.name}` : "Select an organization to view projects."}</p></div>{canCreate && <button className="dashboard-create-button" type="button" onClick={() => { setFormOpen(true); setFormError(null); }}>+ Create Project</button>}</header>
    {notice && <p className="projects-notice" role="status">{notice}</p>}
    {canCreate && formOpen && <section className="dashboard-panel project-create-panel"><h2>Create project</h2><form onSubmit={create}>
      <label>Project name <span aria-hidden="true">*</span><input required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Website redesign" disabled={submitting} /></label>
      <label>Description <textarea maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" disabled={submitting} /></label>
      <div className="project-date-fields"><label>Start date<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={submitting} /></label><label>Due date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} disabled={submitting} /></label></div>
      {formError && <p className="project-form-error" role="alert">{formError}</p>}<div className="project-form-actions"><button className="secondary-button" type="button" disabled={submitting} onClick={() => setFormOpen(false)}>Cancel</button><button className="dashboard-create-button" type="submit" disabled={submitting}>{submitting ? "Creating…" : "Create Project"}</button></div>
    </form></section>}
    {notice?.includes("could not refresh") && <button className="projects-retry" type="button" onClick={() => void refreshList?.()}>Retry project list</button>}
    <ProjectList key={selectedOrganization?.id ?? "none"} organization={selectedOrganization} registerRefresh={captureRefresh} />
  </div>}</WorkspaceLayout>;
}
