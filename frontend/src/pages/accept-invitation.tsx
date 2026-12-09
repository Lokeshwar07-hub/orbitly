import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ApiError, invitationApi, type InvitationPreview } from "../api/client";
import { FormCard, FormFeedback, SubmitButton, TextField } from "../components/auth-form";
import { useAuth } from "../state/auth-context";

function invitationError(cause: unknown) {
  if (!(cause instanceof ApiError)) return cause instanceof Error ? cause.message : "Unable to continue with this invitation.";
  if (cause.status === 429 || cause.code === "RATE_LIMITED") {
    const seconds = cause.retryAfterSeconds;
    const wait = seconds ? ` Try again in about ${Math.ceil(seconds / 60)} minute${seconds >= 120 ? "s" : ""}.` : " Please wait before trying again.";
    return `Too many invitation requests.${wait}`;
  }
  switch (cause.code) {
    case "INVITATION_INVALID": return "This invitation link is invalid.";
    case "INVITATION_EXPIRED": return "This invitation has expired. Ask an organization admin for a new invitation.";
    case "INVITATION_REVOKED": return "This invitation was revoked. Ask an organization admin for a new invitation.";
    case "INVITATION_ALREADY_ACCEPTED": return "This invitation has already been accepted. Sign in to continue.";
    case "INVITATION_EMAIL_MISMATCH": return "You are signed in with a different email. Sign in with the email address shown on this invitation.";
    case "INVITATION_LOGIN_REQUIRED": return "An account already exists for this invitation. Sign in with that account to accept it.";
    default: return cause.message;
  }
}

export function AcceptInvitationPage() {
  const [search] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { status, user, refreshUser, signOut } = useAuth();
  const token = search.get("token") ?? "";
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewRetry, setPreviewRetry] = useState(0);
  const inFlight = useRef(false);
  const autoAttempt = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    setPreview(null); setPreviewError(null); setPreviewLoading(true); setError(null);
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      setPreviewError("This invitation link is invalid."); setPreviewLoading(false);
      return () => { active = false; };
    }
    invitationApi.preview(token).then((value) => { if (active) setPreview(value); })
      .catch((cause: unknown) => { if (active) setPreviewError(invitationError(cause)); })
      .finally(() => { if (active) setPreviewLoading(false); });
    return () => { active = false; };
  }, [token, previewRetry]);

  const finishAcceptance = async (registration?: { name: string; password: string }) => {
    if (inFlight.current || !preview) return;
    if (!registration && status === "authenticated" && user?.email.toLowerCase() !== preview.email.toLowerCase()) {
      setError("You are signed in with a different email. Sign in with the email address shown on this invitation.");
      return;
    }
    inFlight.current = true; setLoading(true); setError(null);
    try {
      await invitationApi.accept({ token, ...registration });
      await refreshUser();
      navigate("/dashboard", { replace: true });
    } catch (cause) { setError(invitationError(cause)); }
    finally { inFlight.current = false; setLoading(false); }
  };

  const continuation = (location.state as { continueInvitation?: boolean } | null)?.continueInvitation === true;
  useEffect(() => {
    if (!continuation || status !== "authenticated" || !preview || previewLoading || autoAttempt.current === token) return;
    autoAttempt.current = token;
    void finishAcceptance();
  }, [continuation, status, preview, previewLoading, token, user?.email]);

  const submitRegistration = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    const values = new FormData(event.currentTarget);
    const submittedName = String(values.get("invite-name") ?? "").trim();
    const submittedPassword = String(values.get("invite-password") ?? "");
    if (!submittedName || submittedName.length > 100) { setError("Name must contain 1–100 characters."); return; }
    if (submittedPassword.length < 8 || submittedPassword.length > 128) { setError("Password must contain 8–128 characters."); return; }
    await finishAcceptance({ name: submittedName, password: submittedPassword });
  };

  const loginReturn = `${location.pathname}${location.search}`;
  const loginLocation = { pathname: "/login", search: `?returnTo=${encodeURIComponent(loginReturn)}&continueInvitation=1` };
  const signOutAndSwitch = async () => {
    try {
      await signOut();
      navigate(loginLocation, { replace: true });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to sign out."); }
  };

  return <FormCard title="Join your organization" subtitle="Review the invitation before continuing."
    footer={<div className="account-links"><span>Already have an account?</span><Link to={loginLocation}>Sign in</Link></div>}>
    {previewLoading || status === "loading" ? <p role="status">Checking invitation and session…</p>
      : previewError ? <><FormFeedback message={previewError} /><button className="secondary-button" type="button" onClick={() => setPreviewRetry((value) => value + 1)}>Retry invitation check</button></>
      : preview && <>
        <div className="invitation-preview" role="status"><strong>{preview.organizationName}</strong><span>Invited as {preview.role.replace("_", " ")}</span><span>Invitation for {preview.email}</span><span>Expires {new Date(preview.expiresAt).toLocaleDateString()}</span></div>
        {error && <FormFeedback message={error} />}
        {status === "authenticated" ? user?.email.toLowerCase() !== preview.email.toLowerCase()
          ? <button className="primary-button" type="button" disabled={loading} onClick={() => void signOutAndSwitch()}>Sign out and use invited email</button>
          : <button className="primary-button" type="button" disabled={loading} onClick={() => void finishAcceptance()}>{loading ? "Accepting invitation…" : error ? "Retry acceptance" : "Accept invitation"}</button>
          : <form className="auth-form" onSubmit={submitRegistration}>
            <div className="field-stack"><TextField id="invite-name" label="Full name" placeholder="Your name" autoComplete="name" maxLength={100} /><TextField id="invite-password" label="Create password" type="password" placeholder="Create a password" autoComplete="new-password" maxLength={128} hint="Use 8–128 characters." /></div>
            <SubmitButton loading={loading} loadingText="Creating account and joining…">Create account and join</SubmitButton>
          </form>}
      </>}
  </FormCard>;
}
