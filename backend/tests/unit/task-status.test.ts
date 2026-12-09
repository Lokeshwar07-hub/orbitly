import express from "express";
import session from "express-session";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const testDatabaseUrl = "postgresql://test:dummy@localhost:5432/orbitly_test";
const organizationA = "11111111-1111-4111-8111-111111111111";
const organizationB = "22222222-2222-4222-8222-222222222222";
const projectA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const projectB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const membershipA = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const taskA = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

class FakeSessionStore extends session.Store {
  private readonly values = new Map<string, session.SessionData>();
  override get(sid: string, callback: (error: unknown, value?: session.SessionData | null) => void) { callback(null, this.values.get(sid) ?? null); }
  override set(sid: string, value: session.SessionData, callback?: (error?: unknown) => void) { this.values.set(sid, { ...value }); callback?.(); }
  override destroy(sid: string, callback?: (error?: unknown) => void) { this.values.delete(sid); callback?.(); }
  override touch(_sid: string, _value: session.SessionData, callback?: () => void) { callback?.(); }
}

type Status = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";

function makePrisma(options: {
  role?: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE";
  projectOrganizationId?: string;
  projectStatus?: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  taskProjectId?: string;
  status?: Status;
  isBlocked?: boolean;
  assigned?: boolean;
  staleUpdate?: boolean;
  failActivity?: boolean;
} = {}) {
  let task = {
    id: taskA,
    title: "Status task",
    description: null as string | null,
    status: options.status ?? "TODO" as Status,
    priority: "MEDIUM" as const,
    dueDate: null as Date | null,
    isBlocked: options.isBlocked ?? false,
    blockReason: null as string | null,
    projectId: options.taskProjectId ?? projectA,
    createdByMembershipId: membershipA,
    createdAt: new Date("2026-05-01T00:00:00.000Z"),
    updatedAt: new Date("2026-05-01T00:00:00.000Z"),
  };
  const activities: Array<Record<string, unknown>> = [];
  const role = options.role ?? "ADMIN";
  const prisma: Record<string, any> = {};
  prisma.membership = {
    findUnique: vi.fn(async ({ where }: { where: { userId_organizationId: { userId: string; organizationId: string } } }) => ({
      id: membershipA,
      userId: where.userId_organizationId.userId,
      organizationId: where.userId_organizationId.organizationId,
      role,
      organization: { id: organizationA, name: "Test Org" },
    })),
  };
  prisma.project = {
    findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string } }) => {
      if (where.id !== projectA || where.organizationId !== (options.projectOrganizationId ?? organizationA)) return null;
      return { id: projectA, status: options.projectStatus ?? "ACTIVE" };
    }),
  };
  prisma.task = {
    findFirst: vi.fn(async ({ where }: { where: { id: string; projectId: string; assignments?: unknown } }) => {
      if (where.id !== task.id || where.projectId !== task.projectId || task.projectId !== projectA) return null;
      if (where.assignments && options.assigned === false) return null;
      return { ...task };
    }),
    updateMany: vi.fn(async ({ where, data }: { where: { id: string; projectId: string; status: Status }; data: { status: Status } }) => {
      if (options.staleUpdate || where.id !== task.id || where.projectId !== task.projectId || where.status !== task.status) return { count: 0 };
      task = { ...task, status: data.status, updatedAt: new Date("2026-05-02T00:00:00.000Z") };
      return { count: 1 };
    }),
  };
  prisma.activity = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      if (options.failActivity) throw new Error("activity insert diagnostic");
      const activity = { id: `activity-${activities.length + 1}`, ...data };
      activities.push(activity);
      return { id: activity.id };
    }),
  };
  prisma.$transaction = vi.fn(async (callback: (transaction: Record<string, any>) => Promise<unknown>, _options?: unknown) => {
    const taskBefore = { ...task };
    const activityCount = activities.length;
    try {
      return await callback(prisma);
    } catch (error) {
      task = taskBefore;
      activities.splice(activityCount);
      throw error;
    }
  });
  return { prisma, activities, getTask: () => task };
}

async function makeTestApp(prisma: object) {
  vi.resetModules();
  const [{ createTaskRouter }, { errorHandler }] = await Promise.all([
    import("../../src/modules/tasks/task.routes.js"),
    import("../../src/middleware/error.middleware.js"),
  ]);
  const app = express();
  app.use(express.json());
  app.use(session({ store: new FakeSessionStore(), secret: "unit-test-session-secret-with-32-bytes-minimum", resave: false, saveUninitialized: false }));
  app.get("/__test/login/:userId", (req, res, next) => {
    req.session.userId = req.params.userId;
    req.session.save((error) => error ? next(error) : res.status(204).end());
  });
  app.use("/api/v1/organizations", createTaskRouter(prisma as never));
  app.use(errorHandler);
  return app;
}

async function signedInAgent(app: express.Express) {
  const agent = request.agent(app);
  expect((await agent.get("/__test/login/user-a")).status).toBe(204);
  return agent;
}

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("TEST_DATABASE_URL", testDatabaseUrl);
  vi.stubEnv("SESSION_SECRET", "unit-test-session-secret-with-32-bytes-minimum");
  vi.stubEnv("CORS_ORIGINS", "https://ui.orbitly.test");
  vi.stubEnv("DOTENV_CONFIG_PATH", "C:/orbitly-test-only/no-env-file");
});

afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); });

const endpoint = `/api/v1/organizations/${organizationA}/projects/${projectA}/tasks/${taskA}/status`;

describe("task status workflow", () => {
  it.each([
    ["ADMIN", "TODO", "IN_PROGRESS"],
    ["TEAM_LEAD", "IN_PROGRESS", "TODO"],
    ["ADMIN", "IN_PROGRESS", "IN_REVIEW"],
    ["TEAM_LEAD", "IN_REVIEW", "IN_PROGRESS"],
    ["ADMIN", "IN_REVIEW", "DONE"],
    ["TEAM_LEAD", "DONE", "IN_PROGRESS"],
  ] as const)("allows %s to transition %s to %s", async (role, current, next) => {
    const { prisma, activities, getTask } = makePrisma({ role, status: current });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).patch(endpoint).send({ status: next });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "success", data: { task: { id: taskA, status: next } } });
    expect(getTask().status).toBe(next);
    expect(activities).toHaveLength(1);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
  });

  it.each(["IN_REVIEW", "DONE"] as const)("allows an assigned employee to move a shared task to %s", async (next) => {
    const { prisma, activities } = makePrisma({ role: "EMPLOYEE", status: next === "DONE" ? "IN_REVIEW" : "IN_PROGRESS", assigned: true });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).patch(endpoint).send({ status: next });
    expect(response.status).toBe(200);
    expect(response.body.data.task.status).toBe(next);
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        assignments: { some: { projectMember: { projectId: projectA, membershipId: membershipA, membership: { is: { organizationId: organizationA } } } } },
      }),
    }));
    expect(activities).toHaveLength(1);
  });

  it("returns not found for an employee updating an unassigned task", async () => {
    const { prisma, activities } = makePrisma({ role: "EMPLOYEE", assigned: false });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).patch(endpoint).send({ status: "IN_PROGRESS" });
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("TASK_NOT_FOUND");
    expect(prisma.task.updateMany).not.toHaveBeenCalled();
    expect(activities).toHaveLength(0);
  });

  it("prevents employees from reopening a DONE task while managers may reopen it", async () => {
    const employee = makePrisma({ role: "EMPLOYEE", status: "DONE", assigned: true });
    const employeeApp = await makeTestApp(employee.prisma);
    const denied = await (await signedInAgent(employeeApp)).patch(endpoint).send({ status: "IN_PROGRESS" });
    expect(denied.status).toBe(409);
    expect(denied.body.error.code).toBe("TASK_STATUS_TRANSITION_INVALID");
    expect(employee.prisma.task.updateMany).not.toHaveBeenCalled();

    const manager = makePrisma({ role: "ADMIN", status: "DONE" });
    const managerApp = await makeTestApp(manager.prisma);
    const reopened = await (await signedInAgent(managerApp)).patch(endpoint).send({ status: "IN_PROGRESS" });
    expect(reopened.status).toBe(200);
  });

  it("rejects invalid status, missing status, and unknown body fields", async () => {
    const { prisma } = makePrisma();
    const agent = await signedInAgent(await makeTestApp(prisma));
    for (const body of [{}, { status: "BLOCKED" }, { status: "IN_PROGRESS", role: "ADMIN" }, { status: "IN_PROGRESS", userId: "other-user" }]) {
      expect((await agent.patch(endpoint).send(body)).status).toBe(400);
    }
    expect(prisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("rejects disallowed transitions and blocked completion", async () => {
    const invalidTransition = makePrisma({ status: "TODO" });
    const invalidApp = await makeTestApp(invalidTransition.prisma);
    const invalid = await (await signedInAgent(invalidApp)).patch(endpoint).send({ status: "DONE" });
    expect(invalid.status).toBe(409);
    expect(invalid.body.error.code).toBe("TASK_STATUS_TRANSITION_INVALID");

    const blocked = makePrisma({ status: "IN_REVIEW", isBlocked: true });
    const blockedApp = await makeTestApp(blocked.prisma);
    const blockedResponse = await (await signedInAgent(blockedApp)).patch(endpoint).send({ status: "DONE" });
    expect(blockedResponse.status).toBe(409);
    expect(blockedResponse.body.error.code).toBe("TASK_BLOCKED");
    expect(blocked.prisma.task.updateMany).not.toHaveBeenCalled();
    expect(blocked.activities).toHaveLength(0);
  });

  it.each(["COMPLETED", "ARCHIVED"] as const)("rejects status changes in %s projects", async (status) => {
    const { prisma, activities } = makePrisma({ projectStatus: status });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).patch(endpoint).send({ status: "IN_PROGRESS" });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("PROJECT_NOT_ACTIVE");
    expect(prisma.task.updateMany).not.toHaveBeenCalled();
    expect(activities).toHaveLength(0);
  });

  it("hides cross-organization projects and cross-project task IDs", async () => {
    const crossOrg = makePrisma({ projectOrganizationId: organizationB });
    const crossOrgApp = await makeTestApp(crossOrg.prisma);
    const projectResponse = await (await signedInAgent(crossOrgApp)).patch(endpoint).send({ status: "IN_PROGRESS" });
    expect(projectResponse.status).toBe(404);
    expect(projectResponse.body.error.code).toBe("PROJECT_NOT_FOUND");

    const crossProject = makePrisma({ taskProjectId: projectB });
    const crossProjectApp = await makeTestApp(crossProject.prisma);
    const taskResponse = await (await signedInAgent(crossProjectApp)).patch(endpoint).send({ status: "IN_PROGRESS" });
    expect(taskResponse.status).toBe(404);
    expect(taskResponse.body.error.code).toBe("TASK_NOT_FOUND");
    expect(crossProject.prisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("uses a conditional update so stale status changes conflict without Activity", async () => {
    const { prisma, activities, getTask } = makePrisma({ status: "TODO", staleUpdate: true });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).patch(endpoint).send({ status: "IN_PROGRESS" });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("TASK_STATUS_CONFLICT");
    expect(prisma.task.updateMany).toHaveBeenCalledWith({
      where: { id: taskA, projectId: projectA, status: "TODO" },
      data: { status: "IN_PROGRESS" },
    });
    expect(getTask().status).toBe("TODO");
    expect(prisma.activity.create).not.toHaveBeenCalled();
    expect(activities).toHaveLength(0);
  });

  it("records trusted actor and old/new status details atomically", async () => {
    const { prisma, activities, getTask } = makePrisma({ role: "TEAM_LEAD", status: "IN_PROGRESS" });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).patch(endpoint).send({ status: "IN_REVIEW" });
    expect(response.status).toBe(200);
    expect(prisma.activity.create).toHaveBeenCalledWith({
      data: {
        action: "TASK_STATUS_CHANGED",
        details: { from: "IN_PROGRESS", to: "IN_REVIEW" },
        organizationId: organizationA,
        actorUserId: "user-a",
        actorMembershipId: membershipA,
        projectId: projectA,
        taskId: taskA,
      },
      select: { id: true },
    });
    expect(activities).toHaveLength(1);

    const failedActivity = makePrisma({ status: "TODO", failActivity: true });
    const failedApp = await makeTestApp(failedActivity.prisma);
    const failure = await (await signedInAgent(failedApp)).patch(endpoint).send({ status: "IN_PROGRESS" });
    expect(failure.status).toBe(500);
    expect(failure.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(failure.body)).not.toContain("activity insert diagnostic");
    expect(failedActivity.getTask().status).toBe("TODO");
    expect(failedActivity.activities).toHaveLength(0);
  });
});
