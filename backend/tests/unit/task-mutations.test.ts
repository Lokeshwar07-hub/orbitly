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

type Role = "ADMIN" | "TEAM_LEAD" | "EMPLOYEE";
type TaskRecord = {
  id: string;
  title: string;
  description: string | null;
  status: "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";
  priority: "LOW" | "MEDIUM" | "HIGH";
  dueDate: Date | null;
  isBlocked: boolean;
  blockReason: string | null;
  projectId: string;
  createdByMembershipId: string;
  createdAt: Date;
  updatedAt: Date;
};

function makePrisma(options: {
  role?: Role;
  projectOrganizationId?: string;
  projectStatus?: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  projectDueDate?: Date | null;
  projectStartDate?: Date | null;
  task?: TaskRecord | null;
  transactionError?: unknown;
} = {}) {
  let task = options.task === undefined ? {
    id: taskA,
    title: "Existing task",
    description: null,
    status: "IN_PROGRESS" as const,
    priority: "MEDIUM" as const,
    dueDate: new Date("2026-04-20T00:00:00.000Z"),
    isBlocked: false,
    blockReason: null,
    projectId: projectA,
    createdByMembershipId: membershipA,
    createdAt: new Date("2026-04-01T00:00:00.000Z"),
    updatedAt: new Date("2026-04-01T00:00:00.000Z"),
  } : options.task;
  const role = options.role ?? "ADMIN";
  const prisma: Record<string, any> = {};
  prisma.membership = {
    findUnique: vi.fn(async ({ where }: { where: { userId_organizationId: { userId: string; organizationId: string } } }) => ({
      id: membershipA,
      userId: where.userId_organizationId.userId,
      organizationId: where.userId_organizationId.organizationId,
      role,
      organization: { id: organizationA, name: "Orbitly Test Org" },
    })),
  };
  prisma.activity = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "activity-id", ...data })),
  };
  prisma.project = {
    findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string } }) => {
      if (where.id !== projectA || where.organizationId !== (options.projectOrganizationId ?? organizationA)) return null;
      return {
        id: projectA,
        organizationId: options.projectOrganizationId ?? organizationA,
        status: options.projectStatus ?? "ACTIVE",
        startDate: options.projectStartDate === undefined ? null : options.projectStartDate,
        dueDate: options.projectDueDate === undefined ? new Date("2026-05-31T00:00:00.000Z") : options.projectDueDate,
      };
    }),
  };
  prisma.task = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      const now = new Date("2026-04-02T00:00:00.000Z");
      task = {
        id: taskA,
        title: data.title as string,
        description: (data.description as string | null | undefined) ?? null,
        status: "TODO",
        priority: (data.priority as TaskRecord["priority"] | undefined) ?? "MEDIUM",
        dueDate: (data.dueDate as Date | null | undefined) ?? null,
        isBlocked: (data.isBlocked as boolean | undefined) ?? false,
        blockReason: (data.blockReason as string | null | undefined) ?? null,
        projectId: data.projectId as string,
        createdByMembershipId: data.createdByMembershipId as string,
        createdAt: now,
        updatedAt: now,
      };
      return { ...task };
    }),
    findFirst: vi.fn(async ({ where }: { where: { id: string; projectId: string } }) =>
      task?.id === where.id && task.projectId === where.projectId ? { ...task } : null),
    updateMany: vi.fn(async ({ where, data }: { where: { id: string; projectId: string }; data: Partial<TaskRecord> }) => {
      if (!task || task.id !== where.id || task.projectId !== where.projectId) return { count: 0 };
      task = { ...task, ...data, updatedAt: new Date("2026-04-03T00:00:00.000Z") };
      return { count: 1 };
    }),
  };
  prisma.$transaction = vi.fn(async (callback: (transaction: Record<string, any>) => Promise<unknown>) => {
    if (options.transactionError) throw options.transactionError;
    return callback(prisma);
  });
  return prisma;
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

afterAll(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

const projectPath = `/api/v1/organizations/${organizationA}/projects/${projectA}/tasks`;
const taskPath = `${projectPath}/${taskA}`;

describe("task creation and detail editing", () => {
  it.each(["ADMIN", "TEAM_LEAD"] as const)("allows %s to create a task in an active project", async (role) => {
    const prisma = makePrisma({ role });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).post(projectPath).send({
      title: "  Prepare release notes  ",
      description: "Release checklist",
      dueDate: "2026-05-10T00:00:00.000Z",
      priority: "HIGH",
      isBlocked: true,
      blockReason: "Waiting on review",
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ status: "success", data: { task: {
      id: taskA,
      title: "Prepare release notes",
      status: "TODO",
      priority: "HIGH",
      projectId: projectA,
      createdByMembershipId: membershipA,
    } } });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(prisma.task.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        title: "Prepare release notes",
        projectId: projectA,
        createdByMembershipId: membershipA,
        dueDate: new Date("2026-05-10T00:00:00.000Z"),
      }),
    }));
    expect(prisma.task.create.mock.calls[0]?.[0].data).not.toHaveProperty("status");
    expect(prisma.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      action: "TASK_CREATED", organizationId: organizationA, actorUserId: "user-a", actorMembershipId: membershipA,
      projectId: projectA, taskId: taskA, details: { title: "Prepare release notes" },
    }), select: { id: true } });
  });

  it("rejects employee creation and editing", async () => {
    const prisma = makePrisma({ role: "EMPLOYEE" });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const create = await agent.post(projectPath).send({ title: "Nope" });
    const update = await agent.patch(taskPath).send({ title: "Nope" });

    expect(create.status).toBe(403);
    expect(update.status).toBe(403);
    expect(prisma.task.create).not.toHaveBeenCalled();
    expect(prisma.task.updateMany).not.toHaveBeenCalled();
    expect(prisma.activity.create).not.toHaveBeenCalled();
  });

  it.each(["ADMIN", "TEAM_LEAD"] as const)("allows %s to edit task details only", async (role) => {
    const prisma = makePrisma({ role });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).patch(taskPath).send({
      title: "Updated title",
      description: null,
      priority: "LOW",
      isBlocked: true,
      blockReason: "External dependency",
    });

    expect(response.status).toBe(200);
    expect(response.body.data.task).toMatchObject({
      title: "Updated title",
      description: null,
      status: "IN_PROGRESS",
      priority: "LOW",
      isBlocked: true,
      blockReason: "External dependency",
    });
    expect(prisma.task.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: taskA, projectId: projectA },
      data: expect.objectContaining({ title: "Updated title", priority: "LOW" }),
    }));
    expect(prisma.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      action: "TASK_UPDATED", organizationId: organizationA, actorUserId: "user-a", actorMembershipId: membershipA,
      projectId: projectA, taskId: taskA,
      details: { fields: ["title", "description", "priority", "isBlocked", "blockReason"] },
    }), select: { id: true } });
  });

  it("rejects unknown, empty, and authority-bearing request fields", async () => {
    const prisma = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const createBodies = [
      {},
      { title: "Valid", role: "ADMIN" },
      { title: "Valid", createdByMembershipId: membershipA },
      { title: "Valid", projectId: projectB },
      { title: "Valid", organizationId: organizationB },
      { title: "Valid", status: "DONE" },
      { title: "Valid", assignments: [] },
    ];
    for (const body of createBodies) {
      expect((await agent.post(projectPath).send(body)).status).toBe(400);
    }
    const updateBodies = [
      {},
      { title: "Valid", status: "DONE" },
      { title: "Valid", assignments: [] },
      { title: "Valid", createdByMembershipId: membershipA },
      { title: "Valid", projectId: projectB },
      { title: "Valid", organizationId: organizationB },
      { title: "Valid", id: taskA },
    ];
    for (const body of updateBodies) {
      expect((await agent.patch(taskPath).send(body)).status).toBe(400);
    }
    expect(prisma.task.create).not.toHaveBeenCalled();
    expect(prisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("rejects invalid titles, priorities, and date formats", async () => {
    const prisma = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    for (const body of [
      { title: "   " },
      { title: "x".repeat(201) },
      { title: "Valid", priority: "URGENT" },
      { title: "Valid", dueDate: "not-a-date" },
    ]) {
      expect((await agent.post(projectPath).send(body)).status).toBe(400);
    }
    expect(prisma.task.create).not.toHaveBeenCalled();
  });

  it("derives creator and project from trusted context and denies cross-organization projects", async () => {
    const prisma = makePrisma({ projectOrganizationId: organizationB });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.post(projectPath).send({ title: "Scoped task" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("PROJECT_NOT_FOUND");
    expect(prisma.task.create).not.toHaveBeenCalled();

    const validPrisma = makePrisma();
    const validApp = await makeTestApp(validPrisma);
    const created = await (await signedInAgent(validApp)).post(projectPath).send({ title: "Trusted creator" });
    expect(created.status).toBe(201);
    expect(validPrisma.task.create.mock.calls[0]?.[0].data.createdByMembershipId).toBe(membershipA);
  });

  it.each(["COMPLETED", "ARCHIVED"] as const)("rejects task creation and editing in %s projects", async (status) => {
    const prisma = makePrisma({ projectStatus: status });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const create = await agent.post(projectPath).send({ title: "Blocked by project status" });
    const update = await agent.patch(taskPath).send({ title: "Blocked by project status" });

    expect(create.status).toBe(409);
    expect(update.status).toBe(409);
    expect(create.body.error.code).toBe("PROJECT_NOT_ACTIVE");
    expect(update.body.error.code).toBe("PROJECT_NOT_ACTIVE");
    expect(prisma.task.create).not.toHaveBeenCalled();
    expect(prisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("enforces project due date on create and on the effective update date", async () => {
    const prisma = makePrisma({
      projectDueDate: new Date("2026-05-01T00:00:00.000Z"),
      projectStartDate: new Date("2026-04-15T00:00:00.000Z"),
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const invalidCreate = await agent.post(projectPath).send({ title: "Too late", dueDate: "2026-05-02T00:00:00.000Z" });
    expect(invalidCreate.status).toBe(400);
    expect(invalidCreate.body.error.message).toBe("Task due date cannot be later than the project due date.");
    expect(prisma.task.create).not.toHaveBeenCalled();

    const invalidUpdate = await agent.patch(taskPath).send({ dueDate: "2026-05-02T00:00:00.000Z" });
    expect(invalidUpdate.status).toBe(400);
    expect(prisma.task.updateMany).not.toHaveBeenCalled();

    const earlierThanProjectStartIsAllowed = await agent.post(projectPath).send({ title: "Within project due date", dueDate: "2026-04-01T00:00:00.000Z" });
    expect(earlierThanProjectStartIsAllowed.status).toBe(201);

    const noProjectDueDatePrisma = makePrisma({ projectDueDate: null });
    const noProjectDueDateApp = await makeTestApp(noProjectDueDatePrisma);
    const noProjectDueDate = await (await signedInAgent(noProjectDueDateApp)).post(projectPath)
      .send({ title: "No project deadline", dueDate: "2027-05-01T00:00:00.000Z" });
    expect(noProjectDueDate.status).toBe(201);
  });

  it("allows omitted and null due dates and validates an unchanged stored due date", async () => {
    const prisma = makePrisma({ projectDueDate: new Date("2026-05-01T00:00:00.000Z") });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    expect((await agent.post(projectPath).send({ title: "No due date" })).status).toBe(201);
    expect((await agent.post(projectPath).send({ title: "Null due date", dueDate: null })).status).toBe(201);
    const clearDueDate = await agent.patch(taskPath).send({ dueDate: null });
    expect(clearDueDate.status).toBe(200);

    const storedLatePrisma = makePrisma({
      projectDueDate: new Date("2026-05-01T00:00:00.000Z"),
      task: {
        id: taskA, title: "Late existing task", description: null, status: "TODO", priority: "MEDIUM",
        dueDate: new Date("2026-05-02T00:00:00.000Z"), isBlocked: false, blockReason: null,
        projectId: projectA, createdByMembershipId: membershipA,
        createdAt: new Date("2026-04-01T00:00:00.000Z"), updatedAt: new Date("2026-04-01T00:00:00.000Z"),
      },
    });
    const storedLateApp = await makeTestApp(storedLatePrisma);
    const unchangedLateDate = await (await signedInAgent(storedLateApp)).patch(taskPath).send({ title: "Try edit" });
    expect(unchangedLateDate.status).toBe(400);
    expect(storedLatePrisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("returns 404 for cross-project task IDs and invalid IDs", async () => {
    const otherProjectTask = {
      id: taskA, title: "Other project task", description: null, status: "TODO" as const, priority: "MEDIUM" as const,
      dueDate: null, isBlocked: false, blockReason: null, projectId: projectB, createdByMembershipId: membershipA,
      createdAt: new Date(), updatedAt: new Date(),
    };
    const prisma = makePrisma({ task: otherProjectTask });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const crossProject = await agent.patch(taskPath).send({ title: "Wrong parent" });
    expect(crossProject.status).toBe(404);
    expect(crossProject.body.error.code).toBe("TASK_NOT_FOUND");
    const invalidProject = await agent.post(`/api/v1/organizations/${organizationA}/projects/not-a-uuid/tasks`).send({ title: "Invalid" });
    const invalidTask = await agent.patch(`${projectPath}/not-a-uuid`).send({ title: "Invalid" });
    expect(invalidProject.status).toBe(400);
    expect(invalidTask.status).toBe(400);
    expect(prisma.task.updateMany).not.toHaveBeenCalled();
  });

  it("maps serializable write conflicts to a safe conflict response", async () => {
    const prisma = makePrisma({ transactionError: { code: "P2034" } });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).patch(taskPath).send({ title: "Concurrent update" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("TASK_UPDATE_CONFLICT");
  });
});
