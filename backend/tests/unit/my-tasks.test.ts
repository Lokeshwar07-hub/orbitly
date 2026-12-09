import express from "express";
import session from "express-session";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const testDatabaseUrl = "postgresql://test:dummy@localhost:5432/orbitly_test";

class FakeSessionStore extends session.Store {
  private readonly values = new Map<string, session.SessionData>();
  override get(sid: string, callback: (error: unknown, value?: session.SessionData | null) => void) { callback(null, this.values.get(sid) ?? null); }
  override set(sid: string, value: session.SessionData, callback?: (error?: unknown) => void) { this.values.set(sid, { ...value }); callback?.(); }
  override destroy(sid: string, callback?: (error?: unknown) => void) { this.values.delete(sid); callback?.(); }
  override touch(_sid: string, _value: session.SessionData, callback?: () => void) { callback?.(); }
}

type MembershipFixture = { id: string; userId: string; organizationId: string; role: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE" };
type TaskFixture = { task: Record<string, unknown>; assignedMembershipIds: string[] };

function makePrisma(memberships: MembershipFixture[], taskRows: TaskFixture[] = []) {
  const prisma = {
    membership: {
      findMany: vi.fn(async ({ where }: { where: { userId: string }; select: { id: true } }) =>
        memberships.filter((membership) => membership.userId === where.userId).map(({ id }) => ({ id }))),
    },
    task: {
      findMany: vi.fn(async ({ where }: { where: { assignments: { some: { projectMember: { membershipId: { in: string[] } } } } } }) => {
        const allowedMembershipIds = new Set(where.assignments.some.projectMember.membershipId.in);
        return taskRows
          .filter((row) => row.assignedMembershipIds.some((id) => allowedMembershipIds.has(id)))
          .map(({ task }) => task);
      }),
    },
  };
  return prisma;
}

function taskFixture(id: string, organizationId: string, organizationName: string, projectStatus: "ACTIVE" | "COMPLETED" | "ARCHIVED" = "ACTIVE"): TaskFixture {
  return {
    assignedMembershipIds: [],
    task: {
      id,
      title: `Task ${id}`,
      description: null,
      status: "TODO",
      priority: "MEDIUM",
      dueDate: null,
      isBlocked: false,
      blockReason: null,
      projectId: `project-${id}`,
      createdByMembershipId: `creator-${id}`,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-02T00:00:00Z"),
      project: {
        id: `project-${id}`,
        name: `Project ${id}`,
        status: projectStatus,
        organization: { id: organizationId, name: organizationName },
      },
    },
  };
}

async function makeApp(prisma: object) {
  vi.resetModules();
  const [{ createMyTasksRouter }, { errorHandler }] = await Promise.all([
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
  app.use("/api/v1/tasks", createMyTasksRouter(prisma as never));
  app.use(errorHandler);
  return app;
}

async function signedInAgent(app: express.Express, userId = "user-a") {
  const agent = request.agent(app);
  expect((await agent.get(`/__test/login/${userId}`)).status).toBe(204);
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

describe("My Tasks", () => {
  it("requires authentication before querying user memberships", async () => {
    const prisma = makePrisma([{ id: "membership-a", userId: "user-a", organizationId: "org-a", role: "EMPLOYEE" }]);
    const app = await makeApp(prisma);
    const response = await request(app).get("/api/v1/tasks/mine");
    expect(response.status).toBe(401);
    expect(prisma.membership.findMany).not.toHaveBeenCalled();
    expect(prisma.task.findMany).not.toHaveBeenCalled();
  });

  it.each(["EMPLOYEE", "TEAM_LEAD", "ADMIN"] as const)("returns tasks assigned to an authenticated %s membership", async (role) => {
    const memberships = [{ id: `membership-${role.toLowerCase()}`, userId: "user-a", organizationId: "org-a", role }];
    const task = taskFixture("assigned", "org-a", "Alpha");
    task.assignedMembershipIds = [memberships[0].id];
    const prisma = makePrisma(memberships, [task]);
    const response = await (await signedInAgent(await makeApp(prisma))).get("/api/v1/tasks/mine");

    expect(response.status).toBe(200);
    expect(response.body.data.tasks.map((item: { id: string }) => item.id)).toEqual(["assigned"]);
    expect(prisma.membership.findMany).toHaveBeenCalledWith({ where: { userId: "user-a" }, select: { id: true } });
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { assignments: { some: { projectMember: { membershipId: { in: [memberships[0].id] } } } } },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    }));
  });

  it("includes assigned tasks across all of the user's organizations and retains completed or archived project tasks", async () => {
    const memberships: MembershipFixture[] = [
      { id: "membership-alpha", userId: "user-a", organizationId: "org-alpha", role: "TEAM_LEAD" },
      { id: "membership-beta", userId: "user-a", organizationId: "org-beta", role: "EMPLOYEE" },
      { id: "membership-other", userId: "user-b", organizationId: "org-alpha", role: "EMPLOYEE" },
    ];
    const active = taskFixture("active", "org-alpha", "Alpha");
    active.assignedMembershipIds = ["membership-alpha"];
    const completed = taskFixture("completed", "org-beta", "Beta", "COMPLETED");
    completed.assignedMembershipIds = ["membership-beta"];
    const archived = taskFixture("archived", "org-beta", "Beta", "ARCHIVED");
    archived.assignedMembershipIds = ["membership-beta"];
    const otherUser = taskFixture("other-user", "org-alpha", "Alpha");
    otherUser.assignedMembershipIds = ["membership-other"];
    const unassigned = taskFixture("unassigned", "org-alpha", "Alpha");
    const prisma = makePrisma(memberships, [active, completed, archived, otherUser, unassigned]);
    const response = await (await signedInAgent(await makeApp(prisma))).get("/api/v1/tasks/mine");

    expect(response.status).toBe(200);
    expect(response.body.data.tasks.map((item: { id: string }) => item.id)).toEqual(["active", "completed", "archived"]);
    expect(response.body.data.tasks[1].project.status).toBe("COMPLETED");
    expect(response.body.data.tasks[2].project.status).toBe("ARCHIVED");
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { assignments: { some: { projectMember: { membershipId: { in: ["membership-alpha", "membership-beta"] } } } } },
      select: expect.objectContaining({ project: expect.objectContaining({ select: expect.objectContaining({ status: true }) }) }),
    }));
  });

  it("does not query tasks for a user with no organization memberships", async () => {
    const prisma = makePrisma([]);
    const response = await (await signedInAgent(await makeApp(prisma))).get("/api/v1/tasks/mine");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "success", data: { tasks: [] } });
    expect(prisma.task.findMany).not.toHaveBeenCalled();
  });
});
