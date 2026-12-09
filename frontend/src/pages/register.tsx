import { useNavigate } from "react-router-dom";
import { FormCard, TextField, FormFeedback, SubmitButton, useFormSubmission, AccountLinks } from "../components/auth-form";
import { useAuth } from "../state/auth-context";

export function RegisterPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const { loading, message, submit } = useFormSubmission(async form => {
    const values = new FormData(form);
    const name = String(values.get("name")).trim();
    const email = String(values.get("email")).trim();
    const password = String(values.get("password"));
    const confirmPassword = String(values.get("confirmPassword"));
    if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
    if (password !== confirmPassword) throw new Error("Your passwords do not match.");
    await signUp(name, email, password);
    navigate("/login", { replace: true, state: { registered: true, email } });
  });

  return <FormCard title="Create your Orbitly account" subtitle="Get started with your organization’s workspace."
    footer={<AccountLinks to="/login" label="Sign in">Already have an account?</AccountLinks>}>
    <form className="auth-form" onSubmit={submit}>
      <div className="field-stack">
        <TextField id="name" label="Full name" placeholder="Enter your full name" autoComplete="name" maxLength={100} />
        <TextField id="email" label="Email address" type="email" placeholder="you@company.com" autoComplete="email" maxLength={254} />
        <TextField id="password" label="Password" type="password" placeholder="Enter a password" autoComplete="new-password" maxLength={128} hint="Use at least 8 characters." />
        <TextField id="confirmPassword" label="Confirm password" type="password" placeholder="Re-enter your password" autoComplete="new-password" maxLength={128} />
      </div>
      <FormFeedback message={message} />
      <SubmitButton loading={loading} loadingText="Creating account…">Create Account</SubmitButton>
    </form>
  </FormCard>;
}
