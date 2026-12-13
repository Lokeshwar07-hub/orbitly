import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AuthLayout } from "./components/auth-layout";
import { LoginPage } from "./pages/login";
import { RegisterPage } from "./pages/register";
import { ForgotPasswordPage } from "./pages/forgot-password";
import { WelcomePage } from "./pages/welcome";
import { DashboardPage } from "./pages/dashboard";
import { ProjectsPage } from "./pages/projects";
import { ProjectDetailsPage } from "./pages/project-details";
import { TaskDetailsPage } from "./pages/task-details";
import { MembersPage } from "./pages/members";
import { AcceptInvitationPage } from "./pages/accept-invitation";
import { MyTasksPage } from "./pages/my-tasks";
import { DepartmentsPage } from "./pages/departments";
import { ReportsPage } from "./pages/reports";
import { SettingsPage } from "./pages/settings";
import { LandingPage } from "./pages/landing";
import { useAuth } from "./state/auth-context";
import type { ReactNode } from "react";

function LoadingScreen() {
  return <div className="loading-screen" role="status"><span className="spinner spinner--dark" />Checking your session…</div>;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading") return <LoadingScreen />;
  if (status === "unauthenticated") return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  return children;
}

function GuestRoute({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "loading") return <LoadingScreen />;
  if (status === "authenticated") {
    const state = location.state as { from?: string; continueInvitation?: boolean } | null;
    const query = new URLSearchParams(location.search);
    const from = state?.from ?? query.get("returnTo");
    const continueInvitation = state?.continueInvitation === true || query.get("continueInvitation") === "1";
    return <Navigate to={from?.startsWith("/accept-invitation?token=") ? from : "/dashboard"} state={{ continueInvitation }} replace />;
  }
  return children;
}

function LoginRoute() {
  const location = useLocation();
  const registered = Boolean((location.state as { registered?: boolean } | null)?.registered);
  return <AuthLayout><div className="auth-page-stack"><LoginPage />{registered && <p className="registered-notice" role="status">Account created. Sign in to continue.</p>}</div></AuthLayout>;
}

export function App() {
  return <Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/login" element={<GuestRoute><LoginRoute /></GuestRoute>} />
    <Route path="/register" element={<GuestRoute><AuthLayout><RegisterPage /></AuthLayout></GuestRoute>} />
    <Route path="/forgot-password" element={<GuestRoute><AuthLayout><ForgotPasswordPage /></AuthLayout></GuestRoute>} />
    <Route path="/accept-invitation" element={<AuthLayout><AcceptInvitationPage /></AuthLayout>} />
    <Route path="/welcome" element={<ProtectedRoute><WelcomePage /></ProtectedRoute>} />
    <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
    <Route path="/projects" element={<ProtectedRoute><ProjectsPage /></ProtectedRoute>} />
    <Route path="/my-tasks" element={<ProtectedRoute><MyTasksPage /></ProtectedRoute>} />
    <Route path="/members" element={<ProtectedRoute><MembersPage /></ProtectedRoute>} />
    <Route path="/departments" element={<ProtectedRoute><DepartmentsPage /></ProtectedRoute>} />
    <Route path="/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
    <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
    <Route path="/organizations/:organizationId/projects/:projectId/tasks/:taskId" element={<ProtectedRoute><TaskDetailsPage /></ProtectedRoute>} />
    <Route path="/organizations/:organizationId/projects/:projectId" element={<ProtectedRoute><ProjectDetailsPage /></ProtectedRoute>} />
    <Route path="*" element={<RootRedirect />} />
  </Routes>;
}

function RootRedirect() {
  const { status } = useAuth();
  if (status === "loading") return <LoadingScreen />;
  return <Navigate to={status === "authenticated" ? "/dashboard" : "/login"} replace />;
}
