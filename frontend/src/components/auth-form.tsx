import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api/client";

export function FormCard({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="form-card">
      <div className="form-heading"><h1>{title}</h1><p>{subtitle}</p></div>
      {children}
      {footer && <div className="form-footer">{footer}</div>}
    </section>
  );
}

export function TextField({ id, label, type = "text", placeholder, autoComplete, error, hint, maxLength }: {
  id: string; label: string; type?: string; placeholder: string; autoComplete?: string; error?: string; hint?: string; maxLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className={`input-wrap${error ? " input-wrap--error" : ""}`}>
        <input id={id} name={id} type={password && visible ? "text" : type} placeholder={placeholder} required
          autoComplete={autoComplete} aria-invalid={Boolean(error)} aria-describedby={[error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined} maxLength={maxLength} />
        {password && <button className="visibility-toggle" type="button" onClick={() => setVisible(v => !v)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? "Hide" : "Show"}</button>}
      </div>
      {hint && <p className="field-hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export function FormFeedback({ message, error = true }: { message: string | null; error?: boolean }) {
  return message ? <div className={`form-feedback${error ? " form-feedback--error" : " form-feedback--success"}`} role={error ? "alert" : "status"} aria-live="polite">{message}</div> : null;
}

export function SubmitButton({ children, loading, loadingText }: { children: ReactNode; loading: boolean; loadingText: string }) {
  return <button className="primary-button" type="submit" disabled={loading}>{loading ? <><span className="spinner" aria-hidden="true" />{loadingText}</> : children}</button>;
}

export function useFormSubmission(onSubmit: (form: HTMLFormElement) => Promise<void>) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setMessage(null);
    setLoading(true);
    try {
      await onSubmit(event.currentTarget);
    } catch (cause) {
      setMessage(cause instanceof ApiError ? cause.message : cause instanceof Error ? cause.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };
  return { loading, message, submit };
}

export function AccountLinks({ children, to, label }: { children: ReactNode; to: string; label: string }) {
  return <div className="account-links"><span>{children}</span><Link to={to}>{label}</Link></div>;
}
