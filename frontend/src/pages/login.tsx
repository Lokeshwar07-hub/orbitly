import { Link, useLocation, useNavigate } from "react-router-dom";
import { FormCard, TextField, FormFeedback, SubmitButton, useFormSubmission, AccountLinks } from "../components/auth-form";
import { useAuth } from "../state/auth-context";

export function LoginPage() {
  const { signIn, error: sessionError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, message, submit } = useFormSubmission(async form => {
    const values = new FormData(form);
    await signIn(String(values.get("email")).trim(), String(values.get("password")));
    const state = location.state as { from?: string; continueInvitation?: boolean } | null;
    const query = new URLSearchParams(location.search);
    const from = state?.from ?? query.get("returnTo");
    const continueInvitation = state?.continueInvitation === true || query.get("continueInvitation") === "1";
    navigate(from?.startsWith("/accept-invitation?token=") ? from : "/dashboard", { replace: true, state: { continueInvitation } });
  });

  return <FormCard title="Welcome back" subtitle="Sign in to your Orbitly workspace."
    footer={<AccountLinks to="/register" label="Create account">New to Orbitly?</AccountLinks>}>
    <form className="auth-form" onSubmit={submit}>
      <div className="field-stack">
        <TextField id="email" label="Email address" type="email" placeholder="you@company.com" autoComplete="email" maxLength={254} />
        <TextField id="password" label="Password" type="password" placeholder="Enter your password" autoComplete="current-password" maxLength={128} />
      </div>
      <div className="form-options"><label className="checkbox-label"><input type="checkbox" name="remember" /> <span>Remember me</span></label><Link to="/forgot-password">Forgot password?</Link></div>
      <FormFeedback message={message || sessionError} />
      <SubmitButton loading={loading} loadingText="Signing in…">Sign In</SubmitButton>
    </form>
  </FormCard>;
}
