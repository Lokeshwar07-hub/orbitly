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
const projectMemberA = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const projectMemberOtherOrg = "99999999-9999-4999-8999-999999999999";
const projectMemberOtherProject = "88888888-8888-4888-8888-888888888888";

class FakeSessionStore extends session.Store {
  private readonly values = new Map<string, session.SessionData>();
  override get(sid: string, callback: (error: unknown, value?: session.SessionData | null) => void) { callback(null, this.values.get(sid) ?? null); }
  override set(sid: string, value: session.SessionData, callback?: (error?: unknown) => void) { this.values.set(sid, { ...value }); callback?.(); }
  override destroy(sid: string, callback?: (error?: unknown) => void) { this.values.delete(sid); callback?.(); }
  override touch(_sid: string, _value: session.SessionData, callback?: () => void) { callback?.(); }
}

type AssignmentRecord = { id: string; taskId: string; projectMemberId: string; assignedAt: Date };

function makePrisma(options: {
  role?: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE";
  projectOrganizationId?: string;
  projectStatus?: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  taskProjectId?: string;
  projectMembers?: Array<{ id: string; projectId: string; organizationId: string }>;
  assignments?: AssignmentRecord[];
} = {}) {
  const projectMembers = options.projectMembers ?? [
    { id: projectMemberA, projectId: projectA, organizationId: organizationA },
    { id: projectMemberOtherOrg, projectId: projectA, organizationId: organizationB },
    { id: projectMemberOtherProject, projectId: projectB, organizationId: organizationA },
  ];
  const assignments = options.assignments ?? [];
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
  prisma.activity = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "activity-id", ...data })),
  };
  prisma.project = {
    findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string } }) => {
      if (where.id !== projectA || where.organizationId !== (options.projectOrganizationId ?? organizationA)) return null;
      return { id: projectA, status: options.projectStatus ?? "ACTIVE" };
    }),
  };
  prisma.task = {
    findFirst: vi.fn(async ({ where }: { where: { id: string; projectId: string } }) => {
      if (where.id !== taskA || where.projectId !== (options.taskProjectId ?? projectA)) return null;
      return { id: taskA };
    }),
  };
  prisma.projectMember = {
    findFirst: vi.fn(async ({ where }: { where: { id: string; projectId: string; membership: { is: { organizationId: string } } } }) => {
      const member = projectMembers.find((item) => item.id === where.id && item.projectId === where.projectId && item.organizationId === where.membership.is.organizationId);
      return member ? { id: member.id } : null;
    }),
  };
  prisma.taskAssignment = {
    create: vi.fn(async ({ data }: { data: { taskId: string; projectMemberId: string } }) => {
      if (assignments.some((item) => item.taskId === data.taskId && item.projectMemberId === data.projectMemberId)) {
        throw Object.assign(new Error("duplicate assignment diagnostic"), { code: "P2002" });
      }
      const assignment = { id: `assignment-${assignments.length + 1}`, ...data, assignedAt: new Date("2026-04-01T00:00:00.000Z") };
      assignments.push(assignment);
      return assignment;
    }),
    findFirst: vi.fn(async ({ where }: { where: { taskId: string; projectMemberId: string } }) =>
      assignments.find((item) => item.taskId === where.taskId && item.projectMemberId === where.projectMemberId) ?? null),
    deleteMany: vi.fn(async ({ where }: { where: { id: string } }) => {
      const index = assignments.findIndex((item) => item.id === where.id);
      if (index < 0) return { count: 0 };
      assignments.splice(index, 1);
      return { count: 1 };
    }),
  };
  prisma.$transaction = vi.fn(async (callback: (transaction: Record<string, any>) => Promise<unknown>, _options?: unknown) => callback(prisma));
  return { prisma, projectMembers, assignments };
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

const taskPath = `/api/v1/organizations/${organizationA}/projects/${projectA}/tasks/${taskA}`;
const assignmentPath = `${taskPath}/assignments`;

describe("task assignment management", () => {
  it.each(["ADMIN", "TEAM_LEAD"] as const)("allows %s to assign a same-project member", async (role) => {
    const { prisma, assignments } = makePrisma({ role });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).post(assignmentPath).send({ projectMemberId: projectMemberA });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ status: "success", data: { assignment: {
      id: "assignment-1", taskId: taskA, projectMemberId: projectMemberA, assignedAt: expect.any(String),
    } } });
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: projectA, organizationId: organizationA } }));
    expect(prisma.task.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: taskA, projectId: projectA }) }));
    expect(prisma.projectMember.findFirst).toHaveBeenCalledWith({
      where: { id: projectMemberA, projectId: projectA, membership: { is: { organizationId: organizationA } } },
      select: { id: true },
    });
    expect(prisma.taskAssignment.create).toHaveBeenCalledWith({
      data: { taskId: taskA, projectMemberId: projectMemberA },
      select: { id: true, taskId: true, projectMemberId: true, assignedAt: true },
    });
    expect(prisma.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      action: "TASK_ASSIGNED", organizationId: organizationA, actorUserId: "user-a",
      actorMembershipId: membershipA, projectId: projectA, taskId: taskA, details: {},
    }), select: { id: true } });
    expect(assignments).toHaveLength(1);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
  });

  it("denies employees from assigning or removing members", async () => {
    const { prisma } = makePrisma({ role: "EMPLOYEE", assignments: [{ id: "assignment-1", taskId: taskA, projectMemberId: projectMemberA, assignedAt: new Date() }] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const added = await agent.post(assignmentPath).send({ projectMemberId: projectMemberA });
    const removed = await agent.delete(`${assignmentPath}/${projectMemberA}`);
    expect(added.status).toBe(403);
    expect(removed.status).toBe(403);
    expect(prisma.taskAssignment.create).not.toHaveBeenCalled();
    expect(prisma.taskAssignment.deleteMany).not.toHaveBeenCalled();
    expect(prisma.activity.create).not.toHaveBeenCalled();
  });

  it("rejects targets from another organization or project", async () => {
    const { prisma } = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    for (const projectMemberId of [projectMemberOtherOrg, projectMemberOtherProject, "ffffffff-ffff-4fff-8fff-ffffffffffff"]) {
      const response = await agent.post(assignmentPath).send({ projectMemberId });
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("PROJECT_MEMBER_NOT_FOUND");
    }
    expect(prisma.taskAssignment.create).not.toHaveBeenCalled();
  });

  it("hides cross-organization projects and cross-project task IDs", async () => {
    const crossOrgPrisma = makePrisma({ projectOrganizationId: organizationB });
    const crossOrgApp = await makeTestApp(crossOrgPrisma.prisma);
    const crossOrg = await (await signedInAgent(crossOrgApp)).post(assignmentPath).send({ projectMemberId: projectMemberA });
    expect(crossOrg.status).toBe(404);
    expect(crossOrg.body.error.code).toBe("PROJECT_NOT_FOUND");

    const crossProjectPrisma = makePrisma({ taskProjectId: projectB });
    const crossProjectApp = await makeTestApp(crossProjectPrisma.prisma);
    const crossProject = await (await signedInAgent(crossProjectApp)).post(assignmentPath).send({ projectMemberId: projectMemberA });
    expect(crossProject.status).toBe(404);
    expect(crossProject.body.error.code).toBe("TASK_NOT_FOUND");
    expect(crossProjectPrisma.prisma.taskAssignment.create).not.toHaveBeenCalled();
  });

  it("rejects duplicate assignments with a conflict", async () => {
    const { prisma } = makePrisma({ assignments: [{ id: "assignment-1", taskId: taskA, projectMemberId: projectMemberA, assignedAt: new Date() }] });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).post(assignmentPath).send({ projectMemberId: projectMemberA });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("TASK_ASSIGNMENT_EXISTS");
  });

  it.each(["ADMIN", "TEAM_LEAD"] as const)("allows %s to remove only the selected assignment", async (role) => {
    const { prisma, assignments, projectMembers } = makePrisma({
      role,
      assignments: [{ id: "assignment-1", taskId: taskA, projectMemberId: projectMemberA, assignedAt: new Date() }],
    });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).delete(`${assignmentPath}/${projectMemberA}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "success", data: { taskId: taskA, projectMemberId: projectMemberA } });
    expect(assignments).toHaveLength(0);
    expect(projectMembers).toHaveLength(3);
    expect(prisma.taskAssignment.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        taskId: taskA,
        projectMemberId: projectMemberA,
        task: { is: { projectId: projectA, project: { is: { organizationId: organizationA } } } },
        projectMember: { is: { projectId: projectA, membership: { is: { organizationId: organizationA } } } },
      }),
    }));
    expect(prisma.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      action: "TASK_UNASSIGNED", organizationId: organizationA, actorUserId: "user-a",
      actorMembershipId: membershipA, projectId: projectA, taskId: taskA, details: {},
    }), select: { id: true } });
  });

  it("returns consistent not-found errors for unknown tasks and assignments", async () => {
    const noTask = makePrisma({ taskProjectId: projectB });
    const app = await makeTestApp(noTask.prisma);
    const agent = await signedInAgent(app);
    const unknownTask = await agent.delete(`${assignmentPath}/${projectMemberA}`);
    expect(unknownTask.status).toBe(404);
    expect(unknownTask.body.error.code).toBe("TASK_NOT_FOUND");

    const noAssignment = makePrisma();
    const noAssignmentApp = await makeTestApp(noAssignment.prisma);
    const missing = await (await signedInAgent(noAssignmentApp)).delete(`${assignmentPath}/${projectMemberA}`);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("TASK_ASSIGNMENT_NOT_FOUND");
  });

  it.each(["COMPLETED", "ARCHIVED"] as const)("rejects assignment mutations in %s projects", async (status) => {
    const { prisma } = makePrisma({
      projectStatus: status,
      assignments: [{ id: "assignment-1", taskId: taskA, projectMemberId: projectMemberA, assignedAt: new Date() }],
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const added = await agent.post(assignmentPath).send({ projectMemberId: projectMemberA });
    const removed = await agent.delete(`${assignmentPath}/${projectMemberA}`);
    expect(added.status).toBe(409);
    expect(removed.status).toBe(409);
    expect(added.body.error.code).toBe("PROJECT_NOT_ACTIVE");
    expect(prisma.taskAssignment.create).not.toHaveBeenCalled();
    expect(prisma.taskAssignment.deleteMany).not.toHaveBeenCalled();
  });

  it("validates route and body UUIDs and rejects authority fields", async () => {
    const { prisma } = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    expect((await agent.post(`${assignmentPath.slice(0, -taskA.length)}bad-id/assignments`).send({ projectMemberId: projectMemberA })).status).toBe(400);
    expect((await agent.delete(`${assignmentPath}/bad-id`)).status).toBe(400);
    expect((await agent.post(assignmentPath).send({ projectMemberId: "bad-id" })).status).toBe(400);
    expect((await agent.post(assignmentPath).send({ projectMemberId: projectMemberA, role: "ADMIN" })).status).toBe(400);
    expect(prisma.taskAssignment.create).not.toHaveBeenCalled();
    expect(prisma.taskAssignment.deleteMany).not.toHaveBeenCalled();
  });

  it("uses centralized safe handling for database failures", async () => {
    const { prisma } = makePrisma();
    prisma.taskAssignment.create.mockRejectedValue(new Error("private assignment diagnostic"));
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).post(assignmentPath).send({ projectMemberId: projectMemberA });
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(response.body)).not.toContain("private assignment diagnostic");
  });
});
