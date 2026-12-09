import { useState, type FormEvent } from "react";
import { authApi } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";
import { useAuth } from "../state/auth-context";
import "../dashboard.css";

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profilePending, setProfilePending] = useState(false);
  const [passwordPending, setPasswordPending] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const updateName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100) { setProfileError("Name must contain 1 to 100 characters."); return; }
    setProfilePending(true); setProfileError(null); setNotice(null);
    try { await authApi.updateProfile(trimmed); await refreshUser(); setNotice("Your profile name was updated."); }
    catch (cause) { setProfileError(cause instanceof Error ? cause.message : "Unable to update your profile."); }
    finally { setProfilePending(false); }
  };
  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newPassword.length < 8 || newPassword.length > 128) { setPasswordError("New password must contain 8 to 128 characters."); return; }
    if (newPassword !== confirmPassword) { setPasswordError("New password and confirmation do not match."); return; }
    setPasswordPending(true); setPasswordError(null); setNotice(null);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      setNotice("Password changed. Other active sessions have been signed out.");
    } catch (cause) { setPasswordError(cause instanceof Error ? cause.message : "Unable to change your password."); }
    finally { setPasswordPending(false); }
  };

  return <WorkspaceLayout><div className="dashboard-overview projects-overview settings-overview">
    <header className="dashboard-heading"><div><h1>My Settings</h1><p>Manage your personal account details and password.</p></div></header>
    {notice && <p className="projects-notice" role="status">{notice}</p>}
    <section className="dashboard-panel settings-panel"><h2>Profile</h2><p>Your email address is used to sign in and cannot be changed here.</p><form className="settings-form" onSubmit={(event) => void updateName(event)}>
      <label>Full name<input autoComplete="name" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} disabled={profilePending} /></label>
      <label>Email address<input type="email" value={user?.email ?? ""} readOnly aria-readonly="true" /></label>
      {profileError && <p className="project-form-error" role="alert">{profileError}</p>}
      <button className="dashboard-create-button" type="submit" disabled={profilePending || name.trim() === user?.name}>{profilePending ? "Saving…" : "Save profile"}</button>
    </form></section>
    <section className="dashboard-panel settings-panel"><h2>Change password</h2><p>Changing your password signs out other active sessions.</p><form className="settings-form" onSubmit={(event) => void changePassword(event)}>
      <label>Current password<input type="password" autoComplete="current-password" required maxLength={128} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} disabled={passwordPending} /></label>
      <label>New password<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} disabled={passwordPending} /></label>
      <label>Confirm new password<input type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} disabled={passwordPending} /></label>
      {passwordError && <p className="project-form-error" role="alert">{passwordError}</p>}
      <button className="dashboard-create-button" type="submit" disabled={passwordPending}>{passwordPending ? "Changing password…" : "Change password"}</button>
    </form></section>
  </div></WorkspaceLayout>;
}
