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
const taskB = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const taskC = "99999999-9999-4999-8999-999999999999";

class FakeSessionStore extends session.Store {
  private readonly values = new Map<string, session.SessionData>();

  override get(sid: string, callback: (error: unknown, value?: session.SessionData | null) => void) {
    callback(null, this.values.get(sid) ?? null);
  }

  override set(sid: string, value: session.SessionData, callback?: (error?: unknown) => void) {
    this.values.set(sid, { ...value });
    callback?.();
  }

  override destroy(sid: string, callback?: (error?: unknown) => void) {
    this.values.delete(sid);
    callback?.();
  }

  override touch(_sid: string, _value: session.SessionData, callback?: () => void) {
    callback?.();
  }
}

type TaskFixture = {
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
  assignedMembershipIds: string[];
};

function makeTask(id: string, projectId = projectA, assignedMembershipIds: string[] = [membershipA]): TaskFixture {
  const createdAt = new Date(id === taskA ? "2026-01-02T00:00:00.000Z" : "2026-01-01T00:00:00.000Z");
  return {
    id,
    title: `Task ${id.slice(0, 4)}`,
    description: "Task description",
    status: "TODO",
    priority: "MEDIUM",
    dueDate: null,
    isBlocked: false,
    blockReason: null,
    projectId,
    createdByMembershipId: membershipA,
    createdAt,
    updatedAt: createdAt,
    assignedMembershipIds,
  };
}

function selectedTask(task: TaskFixture) {
  const { assignedMembershipIds: _assignedMembershipIds, ...selected } = task;
  return selected;
}

function makePrisma(options: {
  role?: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE";
  isOrganizationMember?: boolean;
  projects?: Array<{ id: string; organizationId: string; memberIds: string[]; status?: string }>;
  tasks?: TaskFixture[];
} = {}) {
  const role = options.role ?? "ADMIN";
  const projects = options.projects ?? [{ id: projectA, organizationId: organizationA, memberIds: [membershipA] }];
  const tasks = options.tasks ?? [makeTask(taskA), makeTask(taskB, projectA, [membershipA, "ffffffff-ffff-4fff-8fff-ffffffffffff"])];

  const prisma = {
    membership: {
      findUnique: vi.fn(async ({ where }: { where: { userId_organizationId: { userId: string; organizationId: string } } }) => {
        const { userId, organizationId } = where.userId_organizationId;
        if (userId !== "user-a" || (organizationId === organizationA && options.isOrganizationMember === false)) return null;
        return {
          id: membershipA,
          userId,
          organizationId,
          role,
          organization: { id: organizationId, name: "Orbitly Test Org" },
        };
      }),
    },
    project: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string; members?: { some: { membershipId: string } } } }) => {
        const project = projects.find((item) => item.id === where.id && item.organizationId === where.organizationId);
        if (!project || (where.members && !project.memberIds.includes(where.members.some.membershipId))) return null;
        return { id: project.id };
      }),
    },
    task: {
      findMany: vi.fn(async ({ where }: { where: { projectId: string; assignments?: unknown } }) => {
        return tasks.filter((task) => {
          if (task.projectId !== where.projectId) return false;
          if (!where.assignments) return true;
          return task.assignedMembershipIds.includes(membershipA);
        }).map(selectedTask);
      }),
      findFirst: vi.fn(async ({ where }: { where: { id: string; projectId: string; assignments?: unknown } }) => {
        const task = tasks.find((item) => item.id === where.id && item.projectId === where.projectId);
        if (!task || (where.assignments && !task.assignedMembershipIds.includes(membershipA))) return null;
        return selectedTask(task);
      }),
    },
  };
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
  app.use(session({
    store: new FakeSessionStore(),
    secret: "unit-test-session-secret-with-32-bytes-minimum",
    resave: false,
    saveUninitialized: false,
  }));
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
  const response = await agent.get("/__test/login/user-a");
  expect(response.status).toBe(204);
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

describe("task read access", () => {
  it("requires authentication and organization membership", async () => {
    const prisma = makePrisma();
    const app = await makeTestApp(prisma);
    const unauthenticated = await request(app).get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks`);
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error.code).toBe("UNAUTHENTICATED");
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();

    const nonMemberPrisma = makePrisma({ isOrganizationMember: false });
    const nonMemberApp = await makeTestApp(nonMemberPrisma);
    const response = await (await signedInAgent(nonMemberApp)).get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks`);
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(nonMemberPrisma.project.findFirst).not.toHaveBeenCalled();
  });

  it.each(["ADMIN", "TEAM_LEAD"] as const)("allows %s to list and read tasks in organization projects", async (role) => {
    const prisma = makePrisma({ role });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const list = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks`);

    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({ status: "success", data: { tasks: [{ id: taskA }, { id: taskB }] } });
    expect(list.body.data.tasks[0]).toHaveProperty("createdByMembershipId", membershipA);
    expect(list.body.data.tasks[0]).not.toHaveProperty("assignments");
    expect(prisma.project.findFirst).toHaveBeenCalledWith({
      where: { id: projectA, organizationId: organizationA },
      select: { id: true },
    });
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { projectId: projectA },
      orderBy: { createdAt: "desc" },
    }));

    const detail = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks/${taskA}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.task).toMatchObject({ id: taskA, projectId: projectA });
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: taskA,
        projectId: projectA,
        project: { is: { id: projectA, organizationId: organizationA } },
      }),
    }));
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({
        assignments: {
          select: {
            id: true,
            assignedAt: true,
            projectMember: {
              select: {
                id: true,
                membership: {
                  select: {
                    id: true,
                    role: true,
                    user: { select: { id: true, name: true, email: true } },
                  },
                },
              },
            },
          },
        },
      }),
    }));
  });

  it("limits employees to tasks assigned through their own project membership", async () => {
    const prisma = makePrisma({ role: "EMPLOYEE" });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks`);

    expect(response.status).toBe(200);
    expect(response.body.data.tasks.map((task: { id: string }) => task.id)).toEqual([taskA, taskB]);
    expect(new Set(response.body.data.tasks.map((task: { id: string }) => task.id)).size).toBe(2);
    expect(prisma.project.findFirst).toHaveBeenCalledWith({
      where: { id: projectA, organizationId: organizationA, members: { some: { membershipId: membershipA } } },
      select: { id: true },
    });
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        projectId: projectA,
        assignments: { some: { projectMember: { projectId: projectA, membershipId: membershipA } } },
      },
    }));

    const detail = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks/${taskA}`);
    expect(detail.status).toBe(200);
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        id: taskA,
        projectId: projectA,
        assignments: { some: { projectMember: { projectId: projectA, membershipId: membershipA } } },
      }),
    }));
  });

  it("returns the same task 404 for unassigned, unknown, and cross-project task IDs", async () => {
    const prisma = makePrisma({
      role: "EMPLOYEE",
      tasks: [makeTask(taskA), makeTask(taskB, projectA, []), makeTask(taskC, projectB)],
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const unassigned = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks/${taskB}`);
    const unknown = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks/ffffffff-ffff-4fff-8fff-ffffffffffff`);
    const crossProject = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks/${taskC}`);
    for (const response of [unassigned, unknown, crossProject]) {
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("TASK_NOT_FOUND");
    }
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        projectId: projectA,
        assignments: { some: { projectMember: { projectId: projectA, membershipId: membershipA } } },
      }),
    }));
  });

  it("hides unknown and cross-organization projects consistently", async () => {
    const prisma = makePrisma({
      projects: [{ id: projectB, organizationId: organizationB, memberIds: [membershipA] }],
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    for (const projectId of [projectB, "ffffffff-ffff-4fff-8fff-ffffffffffff"]) {
      const response = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectId}/tasks`);
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("PROJECT_NOT_FOUND");
    }
    expect(prisma.task.findMany).not.toHaveBeenCalled();
  });

  it("rejects invalid UUIDs and returns an empty list for an accessible project without tasks", async () => {
    const prisma = makePrisma({ tasks: [] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const invalidProject = await agent.get(`/api/v1/organizations/${organizationA}/projects/not-a-uuid/tasks`);
    expect(invalidProject.status).toBe(400);
    expect(prisma.project.findFirst).not.toHaveBeenCalled();

    const membershipQueriesBeforeInvalidOrganization = prisma.membership.findUnique.mock.calls.length;
    const invalidOrganization = await agent.get(`/api/v1/organizations/not-a-uuid/projects/${projectA}/tasks`);
    expect(invalidOrganization.status).toBe(400);
    expect(prisma.membership.findUnique).toHaveBeenCalledTimes(membershipQueriesBeforeInvalidOrganization);

    const invalidTask = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks/not-a-uuid`);
    expect(invalidTask.status).toBe(400);
    expect(prisma.task.findFirst).not.toHaveBeenCalled();

    const empty = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks`);
    expect(empty.status).toBe(200);
    expect(empty.body.data.tasks).toEqual([]);
  });

  it.each(["COMPLETED", "ARCHIVED"])("keeps tasks readable when the project is %s", async (status) => {
    const prisma = makePrisma({
      role: "ADMIN",
      projects: [{ id: projectA, organizationId: organizationA, memberIds: [membershipA], status }],
    });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks`);

    expect(response.status).toBe(200);
    expect(response.body.data.tasks).toHaveLength(2);
    expect(prisma.project.findFirst).toHaveBeenCalled();
  });

  it("forwards Prisma failures through the centralized safe error handler", async () => {
    const prisma = makePrisma();
    prisma.task.findMany.mockRejectedValue(new Error("private task query diagnostic"));
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).get(`/api/v1/organizations/${organizationA}/projects/${projectA}/tasks`);

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(response.body)).not.toContain("private task query diagnostic");
  });
});
