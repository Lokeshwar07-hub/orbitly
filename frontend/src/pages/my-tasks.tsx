import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { taskApi, type MyTask } from "../api/client";
import { WorkspaceLayout } from "../components/workspace-layout";

function taskDate(value: string | null) {
  if (!value) return "No due date";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function MyTasksPage() {
  const [tasks, setTasks] = useState<MyTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    const current = ++requestId.current;
    setLoading(true); setError(null);
    taskApi.listMine().then((items) => { if (current === requestId.current) setTasks(items); })
      .catch((cause: unknown) => { if (current === requestId.current) setError(cause instanceof Error ? cause.message : "Unable to load your tasks."); })
      .finally(() => { if (current === requestId.current) setLoading(false); });
    return () => { requestId.current += 1; };
  }, [retry]);

  return <WorkspaceLayout><div className="dashboard-overview projects-overview my-tasks-overview">
    <header className="dashboard-heading"><div><h1>My Tasks</h1><p>Tasks assigned to you across your organizations.</p></div></header>
    {loading ? <section className="dashboard-panel projects-state" role="status">Loading your tasks…</section>
      : error ? <section className="dashboard-panel projects-state" role="alert"><p>{error}</p><button className="projects-retry" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></section>
      : tasks.length === 0 ? <section className="dashboard-panel projects-state"><h2>No assigned tasks</h2><p>Tasks assigned to you will appear here.</p></section>
      : <ul className="my-task-list">{tasks.map((task) => <li className="dashboard-panel my-task-card" key={task.id}>
        <div className="my-task-main"><div><span className="my-task-organization">{task.project.organization.name} · {task.project.name}</span><Link to={`/organizations/${encodeURIComponent(task.project.organization.id)}/projects/${encodeURIComponent(task.project.id)}/tasks/${encodeURIComponent(task.id)}`}><h2>{task.title}</h2></Link></div>
          <div className="project-task-meta"><span className={`task-status task-status--${task.status.toLowerCase()}`}>{task.status.replace("_", " ")}</span><span className={`task-priority task-priority--${task.priority.toLowerCase()}`}>{task.priority}</span>{task.isBlocked && <span className="task-blocked">Blocked</span>}</div>
        </div>
        <div className="my-task-foot"><time dateTime={task.dueDate ?? undefined}>{taskDate(task.dueDate)}</time>{task.isBlocked && task.blockReason && <span>{task.blockReason}</span>}</div>
      </li>)}</ul>}
  </div></WorkspaceLayout>;
}
