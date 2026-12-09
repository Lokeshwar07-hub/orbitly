import { useState } from "react";
import { Link } from "react-router-dom";
import { FormCard, TextField, FormFeedback, SubmitButton } from "../components/auth-form";

export function ForgotPasswordPage() {
  const [notice, setNotice] = useState<string | null>(null);
  return <FormCard title="Forgot password?" subtitle="Enter your email and we’ll send you a reset link."
    footer={<Link className="back-link" to="/login">← &nbsp;Back to Sign In</Link>}>
    <form className="auth-form" onSubmit={event => { event.preventDefault(); setNotice("Password recovery is not available yet. Please contact your organization administrator."); }}>
      <div className="field-stack"><TextField id="email" label="Email address" type="email" placeholder="you@company.com" autoComplete="email" maxLength={254} /></div>
      <FormFeedback message={notice} />
      <SubmitButton loading={false} loadingText="Sending…">Send Reset Link</SubmitButton>
    </form>
  </FormCard>;
}
