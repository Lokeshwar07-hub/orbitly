import { useEffect, useMemo, useState, type FormEvent } from "react";
import { organizationApi, type DepartmentDetails, type DepartmentSummary, type Organization, type OrganizationMember } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";
import "../dashboard.css";

function DepartmentsContent({ organization }: { organization: Organization | null }) {
  const [departments, setDepartments] = useState<DepartmentSummary[]>([]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [details, setDetails] = useState<DepartmentDetails | null>(null);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [memberId, setMemberId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isAdmin = organization?.role === "ADMIN";

  useEffect(() => {
    let current = true;
    if (!organization) { setDepartments([]); setMembers([]); setSelectedId(""); setDetails(null); setLoading(false); return; }
    setDepartments([]); setMembers([]); setDetails(null); setLoading(true); setError(null);
    Promise.all([organizationApi.listDepartments(organization.id), organizationApi.listMembers(organization.id)])
      .then(([nextDepartments, nextMembers]) => { if (current) { setDepartments(nextDepartments); setMembers(nextMembers); } })
      .catch((cause: unknown) => { if (current) setError(cause instanceof Error ? cause.message : "Unable to load departments."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [organization?.id, retry]);

  useEffect(() => {
    let current = true;
    if (!organization || !selectedId) { setDetails(null); setDetailError(null); return; }
    setDetails(null); setDetailLoading(true); setDetailError(null);
    organizationApi.getDepartment(organization.id, selectedId).then((result) => { if (current) setDetails(result); })
      .catch((cause: unknown) => { if (current) setDetailError(cause instanceof Error ? cause.message : "Unable to load department."); })
      .finally(() => { if (current) setDetailLoading(false); });
    return () => { current = false; };
  }, [organization?.id, selectedId, retry]);

  const assignedIds = useMemo(() => new Set(details?.memberships.map((item) => item.id) ?? []), [details]);
  const addCandidates = members.filter((item) => !assignedIds.has(item.id));
  const resetForm = () => { setName(""); setEditingId(null); };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organization || !isAdmin || submitting) return;
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) { setError("Department name must contain 2 to 80 characters."); return; }
    setSubmitting(true); setError(null); setNotice(null);
    try {
      if (editingId) {
        await organizationApi.updateDepartment(organization.id, editingId, trimmed);
        setNotice("Department updated.");
        setSelectedId(editingId);
      } else {
        const created = await organizationApi.createDepartment(organization.id, trimmed);
        setSelectedId(created.id);
        setNotice("Department created.");
      }
      resetForm(); setRetry((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save department."); }
    finally { setSubmitting(false); }
  };
  const removeDepartment = async () => {
    if (!organization || !selectedId || !isAdmin || submitting) return;
    setSubmitting(true); setError(null);
    try { await organizationApi.deleteDepartment(organization.id, selectedId); setSelectedId(""); setDetails(null); setConfirmDelete(false); setNotice("Department deleted. Members remain in the organization and are no longer assigned to a department."); setRetry((value) => value + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to delete department."); }
    finally { setSubmitting(false); }
  };
  const addMember = async () => {
    if (!organization || !selectedId || !memberId || !isAdmin || submitting) return;
    setSubmitting(true); setError(null);
    try { await organizationApi.addDepartmentMember(organization.id, selectedId, memberId); setMemberId(""); setNotice("Member added to department."); setRetry((value) => value + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to add member."); }
    finally { setSubmitting(false); }
  };
  const removeMember = async (id: string) => {
    if (!organization || !selectedId || !isAdmin || submitting) return;
    setSubmitting(true); setError(null);
    try { await organizationApi.removeDepartmentMember(organization.id, selectedId, id); setNotice("Member removed from department."); setRetry((value) => value + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to remove member."); }
    finally { setSubmitting(false); }
  };

  return <div className="dashboard-overview projects-overview">
    <header className="dashboard-heading"><div><h1>Departments</h1><p>{organization ? `Departments in ${organization.name}` : "Select an organization to view departments."}</p></div></header>
    {notice && <p className="projects-notice" role="status">{notice}</p>}
    {error && <section className="dashboard-panel projects-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></section>}
    {!organization ? <section className="dashboard-panel projects-state"><h2>No organization selected</h2></section> : <>
      {isAdmin && <section className="dashboard-panel project-create-panel"><h2>{editingId ? "Edit department" : "Create department"}</h2><form onSubmit={(event) => void submit(event)}>
        <label>Department name<input required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} disabled={submitting} /></label>
        <div className="project-form-actions">{editingId && <button className="secondary-button" type="button" disabled={submitting} onClick={resetForm}>Cancel</button>}<button className="dashboard-create-button" type="submit" disabled={submitting}>{submitting ? "Saving…" : editingId ? "Save department" : "Create department"}</button></div>
      </form></section>}
      {loading ? <section className="dashboard-panel projects-state" role="status">Loading departments…</section>
        : departments.length === 0 ? <section className="dashboard-panel projects-state"><h2>No departments yet</h2><p>{isAdmin ? "Create a department to organize your organization members." : "Your organization has not created any departments yet."}</p></section>
        : <div className="department-layout"><section className="dashboard-panel departments-list-panel"><h2>Organization departments</h2><ul className="department-list">{departments.map((department) => <li key={department.id}><button className={selectedId === department.id ? "department-choice is-selected" : "department-choice"} type="button" onClick={() => { setSelectedId(department.id); resetForm(); setConfirmDelete(false); }}><span><strong>{department.name}</strong><small>{department.memberCount} {department.memberCount === 1 ? "member" : "members"}</small></span><span aria-hidden="true">›</span></button></li>)}</ul></section>
          <section className="dashboard-panel department-detail-panel">
            {!selectedId ? <div className="projects-state"><h2>Select a department</h2><p>Choose a department to view its members.</p></div>
              : detailLoading ? <div className="projects-state" role="status">Loading department…</div>
                : detailError ? <div className="projects-state" role="alert"><p>{detailError}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></div>
                  : details ? <>
                    <header className="department-detail-heading"><div><h2>{details.name}</h2><p>{details.memberships.length} organization members assigned</p></div>{isAdmin && <div className="project-form-actions"><button className="secondary-button" type="button" onClick={() => { setEditingId(details.id); setName(details.name); }}>Edit</button><button className="project-status-action project-status-action--archive" type="button" onClick={() => setConfirmDelete(true)}>Delete</button></div>}</header>
                    {confirmDelete && <div className="project-status-confirmation"><strong>Delete {details.name}?</strong><p>Members will stay in the organization and their department assignment will be cleared.</p><div className="project-form-actions"><button className="secondary-button" type="button" onClick={() => setConfirmDelete(false)}>Cancel</button><button className="project-status-action project-status-action--archive" type="button" disabled={submitting} onClick={() => void removeDepartment()}>{submitting ? "Deleting…" : "Confirm delete"}</button></div></div>}
                    {isAdmin && <div className="department-add-member"><label htmlFor="department-member-select">Add organization member</label><div><select id="department-member-select" value={memberId} onChange={(event) => setMemberId(event.target.value)} disabled={submitting}><option value="">Select a member</option>{addCandidates.map((item) => <option key={item.id} value={item.id}>{item.user.name} · {item.user.email}</option>)}</select><button className="secondary-button" type="button" disabled={!memberId || submitting} onClick={() => void addMember()}>{submitting ? "Saving…" : "Add member"}</button></div></div>}
                    {details.memberships.length ? <ul className="organization-member-list">{details.memberships.map((item) => <li key={item.id}><div><strong>{item.user.name}</strong><span>{item.user.email} · {item.role.replace("_", " ")}</span></div>{isAdmin && <button className="secondary-button" type="button" disabled={submitting} onClick={() => void removeMember(item.id)}>Remove</button>}</li>)}</ul> : <p className="project-tasks-state">No members are assigned to this department.</p>}
                  </> : null}
          </section>
        </div>}
    </>}
  </div>;
}

export function DepartmentsPage() {
  return <WorkspaceLayout>{(organization) => <DepartmentsContent key={organization?.id ?? "no-org"} organization={organization} />}</WorkspaceLayout>;
}
