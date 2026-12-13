import { Link } from "react-router-dom";
import { ArrowLeft } from "./icons";


import { Logo } from "./logo";

// Stand-in for the Orbitly app's own auth pages, which live in the app's codebase.
// Delete this and the two routes that use it once the landing page sits beside the real ones.
export function AuthPlaceholder({ title }: { title: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-hero px-5">
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-float">
        <Logo className="text-lg text-foreground" />
        <h1 className="mt-8 font-display text-4xl tracking-tight">{title}</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          This page is a placeholder. It will be replaced by the Orbitly app's own page once the
          landing page is connected to the app.
        </p>
        <Link to="/" className="mt-8 inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-medium text-foreground"><ArrowLeft /> Back to home</Link>
      </div>
    </main>
  );
}
