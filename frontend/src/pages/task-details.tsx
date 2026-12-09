import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ApiError, projectApi, taskApi, type Project, type ProjectMember, type Task } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";

function dateText(value: string | null) {
  if (!value) return "Not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function TaskDetailsPage() {
  const { organizationId = "", projectId = "", taskId = "" } = useParams();
  const [project, setProject] = useState<Project | null>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [organizationRole, setOrganizationRole] = useState<"ADMIN" | "TEAM_LEAD" | "EMPLOYEE" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveRef = useRef(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Task["priority"]>("MEDIUM");
  const [dueDate, setDueDate] = useState("");
  const [isBlocked, setIsBlocked] = useState(false);
  const [blockReason, setBlockReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState(false);
  const statusRef = useRef(false);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [membersRetry, setMembersRetry] = useState(0);
  const [memberToAssign, setMemberToAssign] = useState("");
  const [assignmentPending, setAssignmentPending] = useState<string | null>(null);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [assignmentNotice, setAssignmentNotice] = useState<string | null>(null);
  const assignmentRef = useRef(false);
  const membersRequestId = useRef(0);
  const canManage = organizationRole === "ADMIN" || organizationRole === "TEAM_LEAD";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setProject(null);
    setTask(null);
    Promise.all([
      projectApi.getProject(organizationId, projectId),
      taskApi.getForProject(organizationId, projectId, taskId),
    ]).then(([loadedProject, loadedTask]) => {
      if (!active) return;
      setProject(loadedProject);
      setTask(loadedTask);
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof ApiError && cause.status === 404
        ? "Task not found or you do not have access to it."
        : cause instanceof Error ? cause.message : "Unable to load task.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [organizationId, projectId, taskId, retry]);

  useEffect(() => {
    const current = ++membersRequestId.current;
    if (!canManage || project?.status !== "ACTIVE") { setProjectMembers([]); setMembersLoading(false); setMembersError(null); return; }
    setMembersLoading(true); setMembersError(null);
    projectApi.listMembers(organizationId, projectId).then((items) => { if (current === membersRequestId.current) setProjectMembers(items); })
      .catch((cause: unknown) => { if (current === membersRequestId.current) setMembersError(cause instanceof Error ? cause.message : "Unable to load project members."); })
      .finally(() => { if (current === membersRequestId.current) setMembersLoading(false); });
    return () => { membersRequestId.current += 1; };
  }, [canManage, membersRetry, organizationId, project?.status, projectId]);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title); setDescription(task.description ?? ""); setPriority(task.priority);
    setDueDate(task.dueDate?.slice(0, 10) ?? ""); setIsBlocked(task.isBlocked); setBlockReason(task.blockReason ?? "");
  }, [task]);

  const saveTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!task || !project || !canManage || project.status !== "ACTIVE" || saveRef.current) return;
    const cleanTitle = title.trim();
    if (!cleanTitle || cleanTitle.length > 200) { setActionError("Task title must contain 1–200 characters."); return; }
    if (description.length > 5000 || blockReason.length > 1000) { setActionError("Description must be 5000 characters and block reason 1000 characters or fewer."); return; }
    const dueAt = dueDate ? new Date(`${dueDate}T00:00:00.000Z`) : null;
    if (dueDate && (Number.isNaN(dueAt?.getTime()) || dueAt?.toISOString().slice(0, 10) !== dueDate)) { setActionError("Enter a valid due date."); return; }
    saveRef.current = true; setSaving(true); setActionError(null); setNotice(null);
    try {
      const updated = await taskApi.updateForProject(organizationId, projectId, taskId, {
        title: cleanTitle, description: description || null, priority,
        dueDate: dueAt?.toISOString() ?? null, isBlocked,
        blockReason: isBlocked ? (blockReason || null) : null,
      });
      setTask((current) => current ? { ...updated, assignments: current.assignments } : updated); setEditing(false); setNotice("Task changes saved.");
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : "Unable to save task changes."); }
    finally { saveRef.current = false; setSaving(false); }
  };

  const changeStatus = async (next: Task["status"]) => {
    if (!task || !project || project.status !== "ACTIVE" || statusRef.current) return;
    statusRef.current = true; setPendingStatus(true); setActionError(null); setNotice(null);
    try { const updated = await taskApi.updateStatus(organizationId, projectId, taskId, next); setTask((current) => current ? { ...updated, assignments: current.assignments } : updated); setNotice("Task status updated."); }
    catch (cause) { setActionError(cause instanceof ApiError && cause.status === 409 ? "The task changed or this transition is no longer available. Reload the task and try again." : cause instanceof Error ? cause.message : "Unable to update task status."); }
    finally { statusRef.current = false; setPendingStatus(false); }
  };

  const assignedMemberIds = new Set(task?.assignments?.map((assignment) => assignment.projectMember.id) ?? []);
  const eligibleProjectMembers = projectMembers.filter((member) => !assignedMemberIds.has(member.id));
  const changeAssignment = async (projectMemberId: string, add: boolean) => {
    if (!task || !project || project.status !== "ACTIVE" || !canManage || assignmentRef.current) return;
    assignmentRef.current = true; setAssignmentPending(projectMemberId); setAssignmentError(null); setAssignmentNotice(null);
    try {
      if (add) await taskApi.assign(organizationId, projectId, taskId, projectMemberId);
      else await taskApi.removeAssignment(organizationId, projectId, taskId, projectMemberId);
      setAssignmentNotice(add ? "Task assigned." : "Task assignment removed.");
      try { setTask(await taskApi.getForProject(organizationId, projectId, taskId)); }
      catch { setAssignmentError("The assignment changed, but assignees could not refresh. Reload the task to see the latest list."); }
    } catch (cause) { setAssignmentError(cause instanceof Error ? cause.message : "Unable to update task assignments."); }
    finally { assignmentRef.current = false; setAssignmentPending(null); }
  };
  const nextStatuses: Task["status"][] = !task || !project || project.status !== "ACTIVE" ? []
    : task.status === "TODO" ? ["IN_PROGRESS"]
    : task.status === "IN_PROGRESS" ? ["TODO", "IN_REVIEW"]
    : task.status === "IN_REVIEW" ? (task.isBlocked ? ["IN_PROGRESS"] : ["IN_PROGRESS", "DONE"])
    : canManage ? ["IN_PROGRESS"] : [];

  return <WorkspaceLayout initialOrganizationId={organizationId} onOrganizationChange={(organization) => setOrganizationRole(organization?.role ?? null)}>{(selectedOrganization) => {
    if (selectedOrganization && selectedOrganization.id !== organizationId) return <Navigate to="/projects" replace />;
    return <div className="dashboard-overview projects-overview">
      <nav className="project-detail-breadcrumb" aria-label="Breadcrumb">
        <Link to={`/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}`}>{project?.name ?? "Project"}</Link>
        <span aria-hidden="true">/</span><span>{task?.title ?? "Task details"}</span>
      </nav>
      {loading ? <section className="dashboard-panel projects-state" role="status">Loading task…</section>
        : error ? <section className="dashboard-panel projects-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></section>
        : task && project && <>
          <header className="dashboard-heading project-detail-heading">
            <div><h1>{task.title}</h1><span className={`task-status task-status--${task.status.toLowerCase()}`}>{task.status.replace("_", " ")}</span></div>
            <Link className="secondary-button task-back-link" to={`/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}`}>Back to project</Link>
          </header>
          {notice && <p className="projects-notice" role="status">{notice}</p>}
          {actionError && <div className="task-action-error" role="alert"><p>{actionError}</p>{actionError.includes("Reload") && <button type="button" className="projects-retry" onClick={() => setRetry((value) => value + 1)}>Reload task</button>}</div>}
          {project.status !== "ACTIVE" && <p className="project-readonly-note">Tasks in completed or archived projects are read-only.</p>}
          {!editing && <div className="task-workflow-actions">
            {canManage && project.status === "ACTIVE" && <button className="dashboard-create-button" type="button" onClick={() => { setEditing(true); setActionError(null); setNotice(null); }}>Edit Task</button>}
            {nextStatuses.map((status) => <button key={status} type="button" className={status === "DONE" ? "dashboard-create-button" : "secondary-button"} disabled={pendingStatus} onClick={() => void changeStatus(status)}>{pendingStatus ? "Updating…" : `Move to ${status.replace("_", " ")}`}</button>)}
          </div>}
          {editing && canManage && project.status === "ACTIVE" && <section className="dashboard-panel project-create-panel task-detail-edit"><h2>Edit task</h2><form onSubmit={saveTask}>
            <label>Title<input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} disabled={saving} /></label>
            <label>Description<textarea maxLength={5000} value={description} onChange={(event) => setDescription(event.target.value)} disabled={saving} /></label>
            <div className="task-form-grid"><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])} disabled={saving}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select></label><label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} disabled={saving} /></label></div>
            <label className="task-checkbox-label"><input type="checkbox" checked={isBlocked} onChange={(event) => setIsBlocked(event.target.checked)} disabled={saving} />Blocked</label>
            {isBlocked && <label>Block reason<textarea maxLength={1000} value={blockReason} onChange={(event) => setBlockReason(event.target.value)} disabled={saving} /></label>}
            {actionError && <p className="project-form-error" role="alert">{actionError}</p>}
            <div className="project-form-actions"><button className="secondary-button" type="button" disabled={saving} onClick={() => { setEditing(false); setActionError(null); if (task) { setTitle(task.title); setDescription(task.description ?? ""); setPriority(task.priority); setDueDate(task.dueDate?.slice(0, 10) ?? ""); setIsBlocked(task.isBlocked); setBlockReason(task.blockReason ?? ""); } }}>Cancel</button><button className="dashboard-create-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div>
          </form></section>}
          <section className="dashboard-panel project-detail-card task-detail-card">
            <div className="task-detail-badges">
              <span className={`task-priority task-priority--${task.priority.toLowerCase()}`}>{task.priority} priority</span>
              {task.isBlocked && <span className="task-blocked">Blocked</span>}
            </div>
            <div><h2>Description</h2><p>{task.description?.trim() || "No description provided."}</p></div>
            {task.isBlocked && task.blockReason && <div className="task-block-reason"><h2>Block reason</h2><p>{task.blockReason}</p></div>}
            <div className="project-detail-grid">
              <div><strong>Project</strong><span>{project.name}</span></div>
              <div><strong>Due date</strong><span>{dateText(task.dueDate)}</span></div>
              <div><strong>Created</strong><span>{dateText(task.createdAt)}</span></div>
              <div><strong>Last updated</strong><span>{dateText(task.updatedAt)}</span></div>
            </div>
          </section>
          <section className="dashboard-panel task-assignments-panel" aria-labelledby="task-assignees-title">
            <header className="project-tasks-header"><div><h2 id="task-assignees-title">Assignees</h2><p>Task status is shared by everyone assigned to this task.</p></div><span>{task.assignments?.length ?? 0}</span></header>
            {assignmentNotice && <p className="projects-notice" role="status">{assignmentNotice}</p>}
            {assignmentError && <div className="task-action-error" role="alert"><p>{assignmentError}</p>{assignmentError.includes("Reload") && <button type="button" className="projects-retry" onClick={() => setRetry((value) => value + 1)}>Reload task</button>}</div>}
            {canManage && project.status === "ACTIVE" && <div className="task-assignment-add">
              <label htmlFor="task-assignee-picker">Assign a project member</label>
              {membersLoading ? <p role="status">Loading eligible project members…</p> : membersError ? <div role="alert"><p>{membersError}</p><button type="button" className="projects-retry" onClick={() => setMembersRetry((value) => value + 1)}>Retry</button></div> : <div>
                <select id="task-assignee-picker" value={memberToAssign} onChange={(event) => setMemberToAssign(event.target.value)} disabled={assignmentPending !== null || eligibleProjectMembers.length === 0}>
                  <option value="">{eligibleProjectMembers.length ? "Choose a project member" : "All project members are assigned"}</option>
                  {eligibleProjectMembers.map((member) => <option key={member.id} value={member.id}>{member.membership.user.name} · {member.membership.user.email}</option>)}
                </select>
                <button className="dashboard-create-button" type="button" disabled={!memberToAssign || assignmentPending !== null} onClick={() => void changeAssignment(memberToAssign, true)}>{assignmentPending === memberToAssign ? "Assigning…" : "Assign task"}</button>
              </div>}
            </div>}
            {!task.assignments?.length ? <p className="project-tasks-state">No one is assigned to this task yet.</p>
              : <ul className="organization-member-list">{task.assignments.map((assignment) => <li key={assignment.id}>
                <div><strong>{assignment.projectMember.membership.user.name}</strong><span>{assignment.projectMember.membership.user.email} · {assignment.projectMember.membership.role.replace("_", " ")}</span></div>
                {canManage && project.status === "ACTIVE" && <button className="project-status-action project-status-action--archive" type="button" disabled={assignmentPending !== null} onClick={() => void changeAssignment(assignment.projectMember.id, false)}>{assignmentPending === assignment.projectMember.id ? "Removing…" : "Remove"}</button>}
              </li>)}</ul>}
          </section>
        </>}
    </div>;
  }}</WorkspaceLayout>;
}
