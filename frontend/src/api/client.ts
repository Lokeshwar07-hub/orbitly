const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/$/, "");

type ApiEnvelope<T> = {
  status: "success";
  message?: string;
  data: T;
};

type ApiErrorEnvelope = {
  status: "error";
  error?: { code?: string; message?: string };
};

export type Membership = {
  id: string;
  organizationId: string;
  role: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE";
  organization: { id: string; name: string };
};

export type User = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  memberships?: Membership[];
};

export type Organization = { id: string; name: string; membershipId: string; role: Membership["role"] };
export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  startDate: string | null;
  dueDate: string | null;
  organizationId: string;
  createdAt: string;
  updatedAt: string;
};

export type Task = {
  id: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH";
  dueDate: string | null;
  isBlocked: boolean;
  blockReason: string | null;
  projectId: string;
  createdByMembershipId: string;
  createdAt: string;
  updatedAt: string;
  assignments?: TaskAssignment[];
};

export type ProjectMember = {
  id: string;
  membershipId: string;
  joinedAt: string;
  isProjectCreator: boolean;
  membership: { id: string; role: Membership["role"]; user: Pick<User, "id" | "name" | "email"> };
};

export type TaskAssignment = {
  id: string;
  assignedAt: string;
  projectMember: { id: string; membership: { id: string; role: Membership["role"]; user: Pick<User, "id" | "name" | "email"> } };
};

export type MyTask = Task & {
  project: { id: string; name: string; status: Project["status"]; organization: { id: string; name: string } };
};

export type DashboardActivity = { id: string; action: string; details: unknown; createdAt: string; actor: { name: string } | null; project: { id: string; name: string } | null; task: { id: string; title: string; projectId: string } | null };
export type DashboardData = {
  projects: { total: number; byStatus: Record<"ACTIVE" | "COMPLETED" | "ARCHIVED", number> };
  tasks: { total: number; byStatus: Record<"TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE", number>; assignedToMe: number; overdue: number; upcomingCount: number; upcoming: Array<{ id: string; title: string; dueDate: string; status: Task["status"]; projectId: string; project: { name: string } }> };
  activity: DashboardActivity[];
  workload: Array<{ membershipId: string; memberName: string; role: Membership["role"]; assignedTasks: number; inProgressTasks: number; overdueTasks: number; completedTasks: number }>;
};

export type TaskInput = {
  title: string;
  description?: string | null;
  dueDate?: string | null;
  priority?: "LOW" | "MEDIUM" | "HIGH";
  isBlocked?: boolean;
  blockReason?: string | null;
};

export type OrganizationMember = { id: string; role: Membership["role"]; createdAt: string; user: Pick<User, "id" | "name" | "email"> };
export type OrganizationInvitation = { id: string; email: string; role: Exclude<Membership["role"], "ADMIN">; expiresAt: string; createdAt: string };
export type AcceptedMembership = { id: string; organizationId: string; role: Membership["role"]; organization: { id: string; name: string } };
export type InvitationPreview = { email: string; role: Exclude<Membership["role"], "ADMIN">; organizationName: string; expiresAt: string };
export type Department = { id: string; name: string; organizationId: string; createdAt: string; updatedAt: string };
export type DepartmentSummary = Department & { memberCount: number };
export type DepartmentMember = { id: string; role: Membership["role"]; user: Pick<User, "id" | "name" | "email"> };
export type DepartmentDetails = Department & { memberships: DepartmentMember[] };
export type OrganizationReports = {
  projects: {
    total: number;
    byStatus: Record<"ACTIVE" | "COMPLETED" | "ARCHIVED", number>;
    progress: Array<{ id: string; name: string; status: Project["status"]; totalTasks: number; completedTasks: number; completionRate: number }>;
  };
  tasks: { total: number; byStatus: Record<Task["status"], number>; completionRate: number; overdue: number; completedWithinPeriod: null };
  workload: Array<{ membershipId: string; memberName: string; role: Membership["role"]; departmentName: string | null; assignedTasks: number; openTasks: number; overdueTasks: number }>;
  reportingNote: string;
};

export class ApiError extends Error {
  readonly code?: string;
  readonly status: number;
  readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

let csrfToken: string | null = null;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (init.method && !["GET", "HEAD", "OPTIONS"].includes(init.method.toUpperCase())) {
    if (!csrfToken) await getCsrfToken();
    if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiError("Unable to reach Orbitly. Check your connection and try again.", 0, "NETWORK_ERROR");
  }

  const payload = (await response.json().catch(() => null)) as ApiEnvelope<T> | ApiErrorEnvelope | null;
  if (!response.ok) {
    if (response.status === 403 && (payload as ApiErrorEnvelope | null)?.error?.code === "CSRF_INVALID") {
      csrfToken = null;
    }
    const error = payload && "error" in payload ? payload.error : undefined;
    const retryAfter = Number(response.headers.get("Retry-After"));
    const rateLimited = response.status === 429;
    throw new ApiError(
      error?.message || (rateLimited ? "Too many requests. Please wait and try again." : "Something went wrong. Please try again."),
      response.status,
      error?.code ?? (rateLimited ? "RATE_LIMITED" : undefined),
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
    );
  }
  return payload as T;
}

export async function getCsrfToken(): Promise<void> {
  const response = await request<ApiEnvelope<{ csrfToken: string }>>("/auth/csrf", { method: "GET" });
  csrfToken = response.data.csrfToken;
}

export const authApi = {
  async initialize(): Promise<User> {
    await getCsrfToken();
    const response = await request<ApiEnvelope<{ user: User }>>("/auth/me");
    return response.data.user;
  },

  async login(input: { email: string; password: string }): Promise<User> {
    const response = await request<ApiEnvelope<{ user: User; csrfToken: string }>>("/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
    csrfToken = response.data.csrfToken;
    // The login response intentionally returns only the user id; /me is the
    // authoritative source for the user's profile and organization memberships.
    const current = await request<ApiEnvelope<{ user: User }>>("/auth/me");
    return current.data.user;
  },

  async register(input: { name: string; email: string; password: string }): Promise<User> {
    const response = await request<ApiEnvelope<{ user: User }>>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return response.data.user;
  },

  async updateProfile(name: string): Promise<Pick<User, "id" | "name" | "email" | "createdAt">> {
    const response = await request<ApiEnvelope<{ user: Pick<User, "id" | "name" | "email" | "createdAt"> }>>("/auth/me", {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
    return response.data.user;
  },

  async changePassword(input: { currentPassword: string; newPassword: string }): Promise<void> {
    const response = await request<ApiEnvelope<{ csrfToken: string }>>("/auth/me/password", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
    csrfToken = response.data.csrfToken;
  },

  async logout(): Promise<void> {
    await request<ApiEnvelope<unknown>>("/auth/logout", { method: "POST" });
    csrfToken = null;
  },
};

export const organizationApi = {
  async dashboard(organizationId: string, range?: { from?: string; to?: string }): Promise<DashboardData> {
    const params = new URLSearchParams();
    if (range?.from) params.set("from", range.from);
    if (range?.to) params.set("to", range.to);
    const query = params.size ? `?${params.toString()}` : "";
    const response = await request<ApiEnvelope<{ dashboard: DashboardData }>>(`/organizations/${encodeURIComponent(organizationId)}/dashboard${query}`);
    return response.data.dashboard;
  },
  async list(): Promise<Organization[]> {
    const response = await request<ApiEnvelope<{ organizations: Organization[] }>>("/organizations");
    return response.data.organizations;
  },
  async listProjects(organizationId: string): Promise<Project[]> {
    const response = await request<ApiEnvelope<{ projects: Project[] }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects`,
    );
    return response.data.projects;
  },
  async create(name: string): Promise<Organization> {
    const response = await request<ApiEnvelope<{ organization: Organization }>>("/organizations", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
    return response.data.organization;
  },
  async listMembers(organizationId: string): Promise<OrganizationMember[]> {
    const response = await request<ApiEnvelope<{ members: OrganizationMember[] }>>(`/organizations/${encodeURIComponent(organizationId)}/members`);
    return response.data.members;
  },
  async listInvitations(organizationId: string): Promise<OrganizationInvitation[]> {
    const response = await request<ApiEnvelope<{ invitations: OrganizationInvitation[] }>>(`/organizations/${encodeURIComponent(organizationId)}/invitations`);
    return response.data.invitations;
  },
  async invite(organizationId: string, input: { email: string; role: Exclude<Membership["role"], "ADMIN"> }): Promise<{ invitation: OrganizationInvitation; acceptanceUrl?: string }> {
    const response = await request<ApiEnvelope<{ invitation: OrganizationInvitation; acceptanceUrl?: string }>>(`/organizations/${encodeURIComponent(organizationId)}/invitations`, { method: "POST", body: JSON.stringify(input) });
    return response.data;
  },
  async revokeInvitation(organizationId: string, invitationId: string): Promise<void> {
    await request<ApiEnvelope<{ invitation: { id: string; status: "REVOKED" } }>>(`/organizations/${encodeURIComponent(organizationId)}/invitations/${encodeURIComponent(invitationId)}`, { method: "DELETE" });
  },
  async listDepartments(organizationId: string): Promise<DepartmentSummary[]> {
    const response = await request<ApiEnvelope<{ departments: DepartmentSummary[] }>>(`/organizations/${encodeURIComponent(organizationId)}/departments`);
    return response.data.departments;
  },
  async getDepartment(organizationId: string, departmentId: string): Promise<DepartmentDetails> {
    const response = await request<ApiEnvelope<{ department: DepartmentDetails }>>(`/organizations/${encodeURIComponent(organizationId)}/departments/${encodeURIComponent(departmentId)}`);
    return response.data.department;
  },
  async createDepartment(organizationId: string, name: string): Promise<Department> {
    const response = await request<ApiEnvelope<{ department: Department }>>(`/organizations/${encodeURIComponent(organizationId)}/departments`, { method: "POST", body: JSON.stringify({ name }) });
    return response.data.department;
  },
  async updateDepartment(organizationId: string, departmentId: string, name: string): Promise<Department> {
    const response = await request<ApiEnvelope<{ department: Department }>>(`/organizations/${encodeURIComponent(organizationId)}/departments/${encodeURIComponent(departmentId)}`, { method: "PATCH", body: JSON.stringify({ name }) });
    return response.data.department;
  },
  async deleteDepartment(organizationId: string, departmentId: string): Promise<void> {
    await request<ApiEnvelope<{ department: { id: string } }>>(`/organizations/${encodeURIComponent(organizationId)}/departments/${encodeURIComponent(departmentId)}`, { method: "DELETE" });
  },
  async addDepartmentMember(organizationId: string, departmentId: string, membershipId: string): Promise<void> {
    await request<ApiEnvelope<{ membership: { membershipId: string; departmentId: string } }>>(`/organizations/${encodeURIComponent(organizationId)}/departments/${encodeURIComponent(departmentId)}/members/${encodeURIComponent(membershipId)}`, { method: "POST" });
  },
  async removeDepartmentMember(organizationId: string, departmentId: string, membershipId: string): Promise<void> {
    await request<ApiEnvelope<{ membership: { membershipId: string; departmentId: string } }>>(`/organizations/${encodeURIComponent(organizationId)}/departments/${encodeURIComponent(departmentId)}/members/${encodeURIComponent(membershipId)}`, { method: "DELETE" });
  },
  async reports(organizationId: string): Promise<OrganizationReports> {
    const response = await request<ApiEnvelope<{ reports: OrganizationReports }>>(`/organizations/${encodeURIComponent(organizationId)}/reports`);
    return response.data.reports;
  },
};

export const invitationApi = {
  async preview(token: string): Promise<InvitationPreview> {
    const existing = invitationPreviewRequests.get(token);
    if (existing) return existing;
    const pending = request<ApiEnvelope<{ invitation: InvitationPreview }>>(`/invitations/preview?token=${encodeURIComponent(token)}`).then((response) => response.data.invitation);
    invitationPreviewRequests.set(token, pending);
    try { return await pending; }
    finally { if (invitationPreviewRequests.get(token) === pending) invitationPreviewRequests.delete(token); }
  },
  async accept(input: { token: string; name?: string; password?: string }): Promise<{ membership: AcceptedMembership; csrfToken?: string }> {
    const response = await request<ApiEnvelope<{ membership: AcceptedMembership; csrfToken?: string }>>("/invitations/accept", { method: "POST", body: JSON.stringify(input) });
    if (response.data.csrfToken) csrfToken = response.data.csrfToken;
    return response.data;
  },
};

const invitationPreviewRequests = new Map<string, Promise<InvitationPreview>>();

export type CreateProjectInput = {
  name: string;
  description?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
};

export const projectApi = {
  async listMembers(organizationId: string, projectId: string): Promise<ProjectMember[]> {
    const response = await request<ApiEnvelope<{ members: ProjectMember[] }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/members`,
    );
    return response.data.members;
  },
  async addMember(organizationId: string, projectId: string, membershipId: string): Promise<{ id: string; membershipId: string; joinedAt: string }> {
    const response = await request<ApiEnvelope<{ projectMember: { id: string; membershipId: string; joinedAt: string } }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/members`,
      { method: "POST", body: JSON.stringify({ membershipId }) },
    );
    return response.data.projectMember;
  },
  async removeMember(organizationId: string, projectId: string, membershipId: string): Promise<void> {
    await request<ApiEnvelope<{ membershipId: string }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(membershipId)}`,
      { method: "DELETE" },
    );
  },
  async getProject(organizationId: string, projectId: string): Promise<Project> {
    const response = await request<ApiEnvelope<{ project: Project }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}`,
    );
    return response.data.project;
  },
  async updateProject(organizationId: string, projectId: string, input: Partial<CreateProjectInput>): Promise<Project> {
    const response = await request<ApiEnvelope<{ project: Project }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}`,
      { method: "PATCH", body: JSON.stringify(input) },
    );
    return response.data.project;
  },
  async archive(organizationId: string, projectId: string): Promise<Project> {
    const response = await request<ApiEnvelope<{ project: Project }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/archive`,
      { method: "POST" },
    );
    return response.data.project;
  },
  async restore(organizationId: string, projectId: string): Promise<Project> {
    const response = await request<ApiEnvelope<{ project: Project }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/restore`,
      { method: "POST" },
    );
    return response.data.project;
  },
  async create(organizationId: string, input: CreateProjectInput): Promise<Project> {
    const response = await request<ApiEnvelope<{ project: Project }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects`,
      { method: "POST", body: JSON.stringify(input) },
    );
    return response.data.project;
  },
};

export const taskApi = {
  async listMine(): Promise<MyTask[]> {
    const response = await request<ApiEnvelope<{ tasks: MyTask[] }>>("/tasks/mine");
    return response.data.tasks;
  },
  async listForProject(organizationId: string, projectId: string): Promise<Task[]> {
    const response = await request<ApiEnvelope<{ tasks: Task[] }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks`,
    );
    return response.data.tasks;
  },
  async getForProject(organizationId: string, projectId: string, taskId: string): Promise<Task> {
    const response = await request<ApiEnvelope<{ task: Task }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    );
    return response.data.task;
  },
  async createForProject(organizationId: string, projectId: string, input: TaskInput): Promise<Task> {
    const response = await request<ApiEnvelope<{ task: Task }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks`,
      { method: "POST", body: JSON.stringify(input) },
    );
    return response.data.task;
  },
  async updateForProject(organizationId: string, projectId: string, taskId: string, input: Partial<TaskInput>): Promise<Task> {
    const response = await request<ApiEnvelope<{ task: Task }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: "PATCH", body: JSON.stringify(input) },
    );
    return response.data.task;
  },
  async updateStatus(organizationId: string, projectId: string, taskId: string, status: Task["status"]): Promise<Task> {
    const response = await request<ApiEnvelope<{ task: Task }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/status`,
      { method: "PATCH", body: JSON.stringify({ status }) },
    );
    return response.data.task;
  },
  async assign(organizationId: string, projectId: string, taskId: string, projectMemberId: string): Promise<void> {
    await request<ApiEnvelope<{ assignment: { id: string; taskId: string; projectMemberId: string; assignedAt: string } }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/assignments`,
      { method: "POST", body: JSON.stringify({ projectMemberId }) },
    );
  },
  async removeAssignment(organizationId: string, projectId: string, taskId: string, projectMemberId: string): Promise<void> {
    await request<ApiEnvelope<{ taskId: string; projectMemberId: string }>>(
      `/organizations/${encodeURIComponent(organizationId)}/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/assignments/${encodeURIComponent(projectMemberId)}`,
      { method: "DELETE" },
    );
  },
};
