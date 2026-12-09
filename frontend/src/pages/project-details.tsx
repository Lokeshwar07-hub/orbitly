import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { ApiError, organizationApi, projectApi, taskApi, type Organization, type OrganizationMember, type Project, type ProjectMember, type Task } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";

const dateText = (value: string | null) => value ? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "Not set";
const dateInput = (value: string | null) => value ? value.slice(0, 10) : "";
const toIso = (value: string) => value ? new Date(`${value}T00:00:00.000Z`).toISOString() : null;

function taskDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function ProjectTasks({ organizationId, projectId, role, projectStatus, openInitially = false }: { organizationId: string; projectId: string; role: Organization["role"] | undefined; projectStatus: Project["status"]; openInitially?: boolean }) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [creating, setCreating] = useState(openInitially);
  const creatingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Task["priority"]>("MEDIUM");
  const [dueDate, setDueDate] = useState("");
  const [isBlocked, setIsBlocked] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const canManage = role === "ADMIN" || role === "TEAM_LEAD";
  const projectActive = projectStatus === "ACTIVE";

  const refresh = async () => {
    setLoading(true); setError(null);
    try { setTasks(await taskApi.listForProject(organizationId, projectId)); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to load tasks."); return false; }
    finally { setLoading(false); }
  };

  const createTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || !projectActive || creatingRef.current) return;
    const cleanTitle = title.trim();
    if (cleanTitle.length < 1 || cleanTitle.length > 200) { setFormError("Task title must contain 1–200 characters."); return; }
    if (description.length > 5000) { setFormError("Description must be 5000 characters or fewer."); return; }
    if (blockReason.length > 1000) { setFormError("Block reason must be 1000 characters or fewer."); return; }
    const dueAt = dueDate ? new Date(`${dueDate}T00:00:00.000Z`) : null;
    if (dueDate && (Number.isNaN(dueAt?.getTime()) || dueAt?.toISOString().slice(0, 10) !== dueDate)) { setFormError("Enter a valid due date."); return; }
    creatingRef.current = true; setCreating(true); setFormError(null); setNotice(null);
    setSaving(true);
    try {
      await taskApi.createForProject(organizationId, projectId, {
        title: cleanTitle,
        ...(description ? { description } : {}),
        priority,
        ...(dueAt ? { dueDate: dueAt.toISOString() } : {}),
        isBlocked,
        ...(isBlocked && blockReason ? { blockReason } : {}),
      });
      setTitle(""); setDescription(""); setPriority("MEDIUM"); setDueDate(""); setIsBlocked(false); setBlockReason(""); setCreating(false);
      setNotice("Task created.");
      if (!(await refresh())) setNotice("Task created, but the task list could not refresh. Retry to see it.");
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : "Unable to create task."); }
    finally { creatingRef.current = false; setSaving(false); }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setTasks([]);
    taskApi.listForProject(organizationId, projectId)
      .then((items) => { if (active) setTasks(items); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load tasks."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [organizationId, projectId, retry]);

  return <section className="dashboard-panel project-tasks-panel" aria-labelledby="project-tasks-title">
    <header className="project-tasks-header"><div><h2 id="project-tasks-title">Tasks</h2><p>Tasks in this project that are available to you.</p></div></header>
    {notice && <p className="projects-notice" role="status">{notice}</p>}
    {canManage && projectActive && <button className="dashboard-create-button task-create-toggle" type="button" onClick={() => { setCreating((value) => !value); setFormError(null); }}>+ Create Task</button>}
    {canManage && projectActive && creating && <form className="project-create-panel task-form" onSubmit={createTask}>
      <label>Title <span aria-hidden="true">*</span><input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} disabled={saving} /></label>
      <label>Description<textarea maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} disabled={saving} /></label>
      <div className="task-form-grid"><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])} disabled={saving}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></label><label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} disabled={saving} /></label></div>
      <label className="task-checkbox-label"><input type="checkbox" checked={isBlocked} onChange={(event) => setIsBlocked(event.target.checked)} disabled={saving} />Blocked</label>
      {isBlocked && <label>Block reason<textarea maxLength={1000} value={blockReason} onChange={(event) => setBlockReason(event.target.value)} disabled={saving} /></label>}
      {formError && <p className="project-form-error" role="alert">{formError}</p>}
      <div className="project-form-actions"><button className="secondary-button" type="button" disabled={saving} onClick={() => setCreating(false)}>Cancel</button><button className="dashboard-create-button" type="submit" disabled={saving}>{saving ? "Creating…" : "Create task"}</button></div>
    </form>}
    {projectStatus !== "ACTIVE" && <p className="project-readonly-note">Tasks in completed or archived projects are read-only.</p>}
    {loading ? <p className="project-tasks-state" role="status">Loading tasks…</p>
      : error ? <div className="project-tasks-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></div>
      : tasks.length === 0 ? <div className="project-tasks-state"><h3>No tasks yet</h3><p>There are no tasks available in this project.</p></div>
      : <ul className="project-task-list">{tasks.map((task) => <li className="project-task-row" key={task.id}>
        <Link className="project-task-main" to={`/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(task.id)}`}>
          <strong>{task.title}</strong><span>View task details</span>
        </Link>
        <div className="project-task-meta">
          <span className={`task-status task-status--${task.status.toLowerCase()}`}>{task.status.replace("_", " ")}</span>
          <span className={`task-priority task-priority--${task.priority.toLowerCase()}`}>{task.priority}</span>
          {task.dueDate && <span className="project-task-due">Due {taskDate(task.dueDate)}</span>}
          {task.isBlocked && <span className="task-blocked">Blocked</span>}
        </div>
        {task.isBlocked && task.blockReason && <p className="project-task-block-reason">{task.blockReason}</p>}
      </li>)}</ul>}
  </section>;
}

function ProjectMembers({ organizationId, projectId, role, projectStatus }: { organizationId: string; projectId: string; role: Organization["role"] | undefined; projectStatus: Project["status"] }) {
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [organizationMembers, setOrganizationMembers] = useState<OrganizationMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [memberId, setMemberId] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const pendingRef = useRef(false);
  const canManage = role === "ADMIN" || role === "TEAM_LEAD";
  const isActive = projectStatus === "ACTIVE";
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true); setError(null);
    try {
      const [projectMembers, orgMembers] = await Promise.all([
        projectApi.listMembers(organizationId, projectId),
        canManage && isActive ? organizationApi.listMembers(organizationId) : Promise.resolve([]),
      ]);
      if (currentRequest !== requestId.current) return false;
      setMembers(projectMembers); setOrganizationMembers(orgMembers);
      if (memberId && projectMembers.some((item) => item.membershipId === memberId)) setMemberId("");
      return true;
    } catch (cause) {
      if (currentRequest === requestId.current) setError(cause instanceof Error ? cause.message : "Unable to load project members.");
      return false;
    } finally { if (currentRequest === requestId.current) setLoading(false); }
  }, [canManage, isActive, organizationId, projectId]);

  useEffect(() => {
    void load();
    return () => { requestId.current += 1; };
  }, [load, retry]);

  const currentIds = new Set(members.map((item) => item.membershipId));
  const eligible = organizationMembers.filter((item) => !currentIds.has(item.id));
  const add = async () => {
    if (!memberId || pendingRef.current || !canManage || !isActive) return;
    pendingRef.current = true; setPending(memberId); setActionError(null); setNotice(null);
    try {
      await projectApi.addMember(organizationId, projectId, memberId);
      setMemberId(""); setNotice("Project member added.");
      if (!(await load())) setNotice("Member added, but the list could not refresh. Retry to see the update.");
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : "Unable to add project member."); }
    finally { pendingRef.current = false; setPending(null); }
  };

  const remove = async (target: ProjectMember) => {
    if (pendingRef.current || !canManage || !isActive || target.isProjectCreator) return;
    pendingRef.current = true; setPending(target.membershipId); setActionError(null); setNotice(null);
    try {
      await projectApi.removeMember(organizationId, projectId, target.membershipId);
      setNotice("Project member removed.");
      if (!(await load())) setNotice("Member removed, but the list could not refresh. Retry to see the update.");
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : "Unable to remove project member."); }
    finally { pendingRef.current = false; setPending(null); }
  };

  return <section className="dashboard-panel project-members-panel" aria-labelledby="project-members-title">
    <header className="project-tasks-header"><div><h2 id="project-members-title">Project members</h2><p>People who can collaborate on this project.</p></div><span>{members.length}</span></header>
    {notice && <p className="projects-notice" role="status">{notice}</p>}
    {actionError && <p className="project-form-error" role="alert">{actionError}</p>}
    {canManage && isActive && <div className="project-member-add">
      <label htmlFor="project-member-picker">Add an organization member</label>
      <div><select id="project-member-picker" value={memberId} onChange={(event) => setMemberId(event.target.value)} disabled={loading || pending !== null || eligible.length === 0}>
        <option value="">{eligible.length ? "Choose a member" : "No eligible members"}</option>
        {eligible.map((item) => <option key={item.id} value={item.id}>{item.user.name} · {item.user.email} · {item.role.replace("_", " ")}</option>)}
      </select><button className="dashboard-create-button" type="button" disabled={!memberId || pending !== null} onClick={() => void add()}>{pending && !members.some((item) => item.membershipId === pending) ? "Adding…" : "Add member"}</button></div>
    </div>}
    {!isActive && <p className="project-readonly-note">Project membership is read-only while the project is {projectStatus.toLowerCase()}.</p>}
    {loading ? <p className="project-tasks-state" role="status">Loading project members…</p>
      : error ? <div className="project-tasks-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></div>
      : members.length === 0 ? <p className="project-tasks-state">No project members yet.</p>
      : <ul className="organization-member-list">{members.map((member) => <li key={member.id}>
        <div><strong>{member.membership.user.name}</strong><span>{member.membership.user.email}</span></div>
        <span className="task-status">{member.membership.role.replace("_", " ")}</span>
        {canManage && isActive && !member.isProjectCreator && <button className="project-status-action project-status-action--archive" type="button" disabled={pending !== null} onClick={() => void remove(member)}>{pending === member.membershipId ? "Removing…" : "Remove"}</button>}
        {member.isProjectCreator && <span className="project-member-creator">Creator</span>}
      </li>)}</ul>}
  </section>;
}

export function ProjectDetailsPage() {
  const { organizationId = "", projectId = "" } = useParams();
  const location = useLocation();
  const openTaskCreator = (location.state as { openTaskCreator?: boolean } | null)?.openTaskCreator === true;
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusActionNotice, setStatusActionNotice] = useState<string | null>(null);
  const [statusActionError, setStatusActionError] = useState<string | null>(null);
  const [statusActionToConfirm, setStatusActionToConfirm] = useState<"archive" | "restore" | null>(null);
  const [pendingStatusAction, setPendingStatusAction] = useState<"archive" | "restore" | null>(null);
  const pendingStatusActionRef = useRef(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  useEffect(() => { let active = true; setLoading(true); setError(null); setProject(null); projectApi.getProject(organizationId, projectId).then((value) => { if (active) setProject(value); }).catch((cause: unknown) => { if (active) setError(cause instanceof ApiError && cause.status === 404 ? "Project not found or you do not have access to it." : cause instanceof Error ? cause.message : "Unable to load project."); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [organizationId, projectId, retry]);
  useEffect(() => { if (!project) return; setName(project.name); setDescription(project.description ?? ""); setStartDate(dateInput(project.startDate)); setDueDate(dateInput(project.dueDate)); }, [project]);

  const canManageProject = organization?.role === "ADMIN" || organization?.role === "TEAM_LEAD";
  const canEdit = !!canManageProject && project?.status !== "ARCHIVED";
  const canArchive = !!canManageProject && project?.status === "ACTIVE";
  const canRestore = !!canManageProject && project?.status === "ARCHIVED";
  const cancel = () => { if (project) { setName(project.name); setDescription(project.description ?? ""); setStartDate(dateInput(project.startDate)); setDueDate(dateInput(project.dueDate)); } setEditing(false); setFormError(null); };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!project || !canEdit || saving) return;
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 150) { setFormError("Project name must contain 1–150 characters."); return; }
    if (description.length > 5000) { setFormError("Description must be 5000 characters or fewer."); return; }
    if (startDate && dueDate && startDate > dueDate) { setFormError("Start date must be on or before the due date."); return; }
    setSaving(true); setFormError(null); setNotice(null);
    try {
      const updated = await projectApi.updateProject(organizationId, projectId, {
        name: cleanName,
        description: description || null,
        startDate: toIso(startDate),
        dueDate: toIso(dueDate),
      });
      setProject(updated); setEditing(false); setNotice("Project changes saved.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) setFormError("This project is archived and can no longer be edited.");
      else if (cause instanceof ApiError && cause.status === 403) setFormError("You do not have permission to edit this project.");
      else if (cause instanceof ApiError && cause.status === 404) setFormError("Project not found or you do not have access to it.");
      else setFormError(cause instanceof Error ? cause.message : "Unable to save project changes.");
    } finally { setSaving(false); }
  };

  const requestStatusAction = (action: "archive" | "restore") => {
    if (pendingStatusActionRef.current) return;
    setStatusActionError(null);
    setStatusActionNotice(null);
    setStatusActionToConfirm(action);
  };

  const confirmStatusAction = async () => {
    const action = statusActionToConfirm;
    if (!action || !project || !canManageProject || pendingStatusActionRef.current) return;
    if ((action === "archive" && project.status !== "ACTIVE") || (action === "restore" && project.status !== "ARCHIVED")) {
      setStatusActionToConfirm(null);
      setStatusActionError("The project status has changed. Reload the project before trying again.");
      return;
    }

    pendingStatusActionRef.current = true;
    setPendingStatusAction(action);
    setStatusActionError(null);
    setStatusActionNotice(null);
    try {
      const updated = action === "archive"
        ? await projectApi.archive(organizationId, projectId)
        : await projectApi.restore(organizationId, projectId);
      setProject(updated);
      setEditing(false);
      setStatusActionToConfirm(null);
      setStatusActionNotice(action === "archive"
        ? "Project archived. Its work is preserved and the project can be restored later."
        : "Project restored and active again.");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) setStatusActionError("You do not have permission to change this project’s status.");
      else if (cause instanceof ApiError && cause.status === 404) setStatusActionError("Project not found or you do not have access to it.");
      else if (cause instanceof ApiError && cause.status === 409) setStatusActionError("The project status changed or no longer allows this action. Reload the project and try again.");
      else setStatusActionError(cause instanceof Error ? cause.message : "Unable to update the project status.");
    } finally {
      pendingStatusActionRef.current = false;
      setPendingStatusAction(null);
    }
  };

  return <WorkspaceLayout initialOrganizationId={organizationId} onOrganizationChange={setOrganization}>{(selectedOrganization) => {
    if (selectedOrganization && selectedOrganization.id !== organizationId) return <Navigate to="/projects" replace />;
    return <div className="dashboard-overview projects-overview">
      <nav className="project-detail-breadcrumb"><Link to="/projects">Projects</Link><span aria-hidden="true">/</span><span>{project?.name ?? "Project details"}</span></nav>
      {loading ? <section className="dashboard-panel projects-state" role="status">Loading project…</section> : error ? <section className="dashboard-panel projects-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((n) => n + 1)}>Retry</button></section> : project && <>
        <header className="dashboard-heading project-detail-heading"><div><h1>{project.name}</h1><span className={`dashboard-project-status status-${project.status.toLowerCase()}`}>{project.status.replace("_", " ")}</span></div>{!editing && (canEdit || canArchive || canRestore) && <div className="project-detail-actions">
          {canEdit && <button className="dashboard-create-button" type="button" onClick={() => { setEditing(true); setNotice(null); setStatusActionNotice(null); }}>Edit Project</button>}
          {canArchive && <button className="project-status-action project-status-action--archive" type="button" disabled={pendingStatusAction !== null} onClick={() => requestStatusAction("archive")}>Archive Project</button>}
          {canRestore && <button className="dashboard-create-button" type="button" disabled={pendingStatusAction !== null} onClick={() => requestStatusAction("restore")}>Restore Project</button>}
        </div>}</header>
        {notice && <p className="projects-notice" role="status">{notice}</p>}
        {statusActionNotice && <p className="projects-notice" role="status">{statusActionNotice}</p>}
        {statusActionError && !statusActionToConfirm && <p className="project-form-error" role="alert">{statusActionError}</p>}
        {statusActionToConfirm && <section className="project-status-confirmation" aria-labelledby="project-status-confirmation-title">
          <h2 id="project-status-confirmation-title">{statusActionToConfirm === "archive" ? "Archive this project?" : "Restore this project?"}</h2>
          <p>{statusActionToConfirm === "archive"
            ? "The project will become read-only. Its tasks, assignments, comments, members, and activity will be preserved, and you can restore it later."
            : "The project will return to Active. Project editing and management will follow your organization permissions."}</p>
          {statusActionError && <p className="project-form-error" role="alert">{statusActionError}</p>}
          <div className="project-form-actions">
            <button className="secondary-button" type="button" disabled={pendingStatusAction !== null} onClick={() => { setStatusActionToConfirm(null); setStatusActionError(null); }}>Cancel</button>
            <button className={statusActionToConfirm === "archive" ? "project-status-action project-status-action--archive" : "dashboard-create-button"} type="button" disabled={pendingStatusAction !== null} onClick={() => void confirmStatusAction()}>
              {pendingStatusAction === statusActionToConfirm ? (statusActionToConfirm === "archive" ? "Archiving…" : "Restoring…") : (statusActionToConfirm === "archive" ? "Confirm archive" : "Confirm restore")}
            </button>
          </div>
        </section>}
        {editing ? <section className="dashboard-panel project-create-panel"><h2>Edit project</h2><form onSubmit={save}>
          <label>Project name<input required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} disabled={saving} /></label>
          <label>Description<textarea maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} disabled={saving} /></label>
          <div className="project-date-fields"><label>Start date<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={saving} /></label><label>Due date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} disabled={saving} /></label></div>
          {formError && <p className="project-form-error" role="alert">{formError}</p>}<div className="project-form-actions"><button className="secondary-button" type="button" disabled={saving} onClick={cancel}>Cancel</button><button className="dashboard-create-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div>
        </form></section> : <section className="dashboard-panel project-detail-card">
          <h2>Description</h2><p>{project.description?.trim() || "No description provided."}</p>
          <div className="project-detail-grid"><div><strong>Start date</strong><span>{dateText(project.startDate)}</span></div><div><strong>Due date</strong><span>{dateText(project.dueDate)}</span></div><div><strong>Created</strong><span>{dateText(project.createdAt)}</span></div><div><strong>Last updated</strong><span>{dateText(project.updatedAt)}</span></div></div>
          {project.status === "ARCHIVED" && <p className="project-readonly-note">Archived projects are read-only.</p>}
        </section>}
        <ProjectTasks organizationId={organizationId} projectId={projectId} role={organization?.role} projectStatus={project.status} openInitially={openTaskCreator} />
        <ProjectMembers organizationId={organizationId} projectId={projectId} role={organization?.role} projectStatus={project.status} />
      </>}
    </div>;
  }}</WorkspaceLayout>;
}
