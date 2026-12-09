import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, organizationApi, type Organization, type OrganizationInvitation, type OrganizationMember } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";
import "../dashboard.css";

export function MembersPage() {
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"TEAM_LEAD" | "EMPLOYEE">("EMPLOYEE");
  const [submitting, setSubmitting] = useState(false);
  const submitRef = useRef(false);
  const [pendingRevoke, setPendingRevoke] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [developmentUrl, setDevelopmentUrl] = useState<string | null>(null);
  const canInvite = organization?.role === "ADMIN";

  useEffect(() => {
    if (!organization) { setMembers([]); setInvitations([]); return; }
    let active = true;
    setLoading(true); setError(null); setMembers([]); setInvitations([]);
    const load = async () => {
      try {
        const [nextMembers, nextInvitations] = await Promise.all([
          organizationApi.listMembers(organization.id),
          organization.role === "ADMIN" ? organizationApi.listInvitations(organization.id) : Promise.resolve([]),
        ]);
        if (active) { setMembers(nextMembers); setInvitations(nextInvitations); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Unable to load organization members."); }
      finally { if (active) setLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, [organization?.id, organization?.role, retry]);

  const invite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organization || !canInvite || submitRef.current) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) { setFormError("Enter a valid email address."); return; }
    submitRef.current = true; setSubmitting(true); setFormError(null); setNotice(null); setDevelopmentUrl(null);
    try {
      const result = await organizationApi.invite(organization.id, { email: normalizedEmail, role });
      setEmail(""); setDevelopmentUrl(result.acceptanceUrl ?? null); setNotice("Invitation created. No email was sent.");
      setRetry((value) => value + 1);
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : "Unable to create invitation."); }
    finally { submitRef.current = false; setSubmitting(false); }
  };

  const revoke = async (invitationId: string) => {
    if (!organization || pendingRevoke) return;
    setPendingRevoke(invitationId); setError(null);
    try { await organizationApi.revokeInvitation(organization.id, invitationId); setNotice("Invitation revoked."); setRetry((value) => value + 1); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "Unable to revoke invitation."); }
    finally { setPendingRevoke(null); }
  };

  return <WorkspaceLayout onOrganizationChange={setOrganization}>{(selectedOrganization) => <div className="dashboard-overview projects-overview members-overview">
    <header className="dashboard-heading"><div><h1>Members</h1><p>{selectedOrganization ? `People in ${selectedOrganization.name}` : "Select an organization to view its members."}</p></div></header>
    {notice && <p className="projects-notice" role="status">{notice}</p>}
    {loading ? <section className="dashboard-panel projects-state" role="status">Loading members…</section>
      : error ? <section className="dashboard-panel projects-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></section>
      : !selectedOrganization ? <section className="dashboard-panel projects-state"><h2>No organization selected</h2></section>
      : <>
        {canInvite && <section className="dashboard-panel project-create-panel member-invite-panel"><h2>Invite a member</h2><p>Invitations are valid for seven days. Share the development link with the invitee; this app does not send email.</p><form onSubmit={invite}>
          <label>Email address<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={submitting} /></label>
          <label>Organization role<select value={role} onChange={(event) => setRole(event.target.value as "TEAM_LEAD" | "EMPLOYEE")} disabled={submitting}><option value="EMPLOYEE">Employee</option><option value="TEAM_LEAD">Team Lead</option></select></label>
          {formError && <p className="project-form-error" role="alert">{formError}</p>}
          <button className="dashboard-create-button" type="submit" disabled={submitting}>{submitting ? "Creating invitation…" : "Create invitation"}</button>
        </form>{developmentUrl && <div className="invitation-link-box" role="status"><strong>Development invitation link — no email sent</strong><a href={developmentUrl}>{developmentUrl}</a><button className="secondary-button" type="button" onClick={() => void navigator.clipboard?.writeText(developmentUrl)}>Copy link</button></div>}</section>}
        <section className="dashboard-panel members-panel"><header className="project-tasks-header"><h2>Organization members</h2><span>{members.length}</span></header>
          {members.length ? <ul className="organization-member-list">{members.map((member) => <li key={member.id}><div><strong>{member.user.name}</strong><span>{member.user.email}</span></div><span className="task-status">{member.role.replace("_", " ")}</span></li>)}</ul> : <p className="project-tasks-state">No members found.</p>}
        </section>
        {canInvite && <section className="dashboard-panel members-panel"><header className="project-tasks-header"><h2>Pending invitations</h2><span>{invitations.length}</span></header>
          {invitations.length ? <ul className="organization-member-list">{invitations.map((invitation) => <li key={invitation.id}><div><strong>{invitation.email}</strong><span>{invitation.role.replace("_", " ")} · expires {new Date(invitation.expiresAt).toLocaleDateString()}</span></div><button className="project-status-action project-status-action--archive" type="button" disabled={pendingRevoke !== null} onClick={() => void revoke(invitation.id)}>{pendingRevoke === invitation.id ? "Revoking…" : "Revoke"}</button></li>)}</ul> : <p className="project-tasks-state">No pending invitations.</p>}
        </section>}
      </>}
  </div>}</WorkspaceLayout>;
}
