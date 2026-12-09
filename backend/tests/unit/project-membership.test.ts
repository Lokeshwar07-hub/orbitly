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
const membershipB = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const membershipC = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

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

type ProjectRecord = {
  id: string;
  organizationId: string;
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED";
  createdByMembershipId: string;
};

type ProjectMemberRecord = { id: string; projectId: string; membershipId: string; joinedAt: Date };
type TaskAssignmentRecord = { id: string; projectId: string; projectMemberId: string; status: string };

type PrismaOptions = {
  role?: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE";
  organizationMember?: boolean;
  projects?: ProjectRecord[];
  memberships?: Array<{ id: string; organizationId: string }>;
  projectMembers?: ProjectMemberRecord[];
  role?: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE";
  taskAssignments?: TaskAssignmentRecord[];
};

function makePrisma(options: PrismaOptions = {}) {
  const projects = options.projects ?? [{
    id: projectA,
    organizationId: organizationA,
    status: "ACTIVE" as const,
    createdByMembershipId: membershipA,
  }];
  const memberships = options.memberships ?? [
    { id: membershipA, organizationId: organizationA },
    { id: membershipB, organizationId: organizationA },
    { id: membershipC, organizationId: organizationB },
  ];
  const projectMembers = options.projectMembers ?? [];
  const taskAssignments = options.taskAssignments ?? [];
  let nextMemberId = 1;

  const tx = {
    activity: { create: vi.fn(async () => ({ id: "activity-id" })) },
    project: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string } }) =>
        projects.find((project) => project.id === where.id && project.organizationId === where.organizationId) ?? null),
    },
    membership: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string } }) =>
        memberships.find((item) => item.id === where.id && item.organizationId === where.organizationId) ?? null),
    },
    projectMember: {
      create: vi.fn(async ({ data }: { data: { projectId: string; membershipId: string } }) => {
        if (projectMembers.some((item) => item.projectId === data.projectId && item.membershipId === data.membershipId)) {
          throw Object.assign(new Error("unique constraint diagnostic"), { code: "P2002" });
        }
        const member = { id: `project-member-${nextMemberId++}`, ...data, joinedAt: new Date("2026-01-01T00:00:00.000Z") };
        projectMembers.push(member);
        return { id: member.id, membershipId: member.membershipId, joinedAt: member.joinedAt };
      }),
      deleteMany: vi.fn(async ({ where }: { where: { projectId: string; membershipId: string } }) => {
        const index = projectMembers.findIndex((item) =>
          item.projectId === where.projectId && item.membershipId === where.membershipId,
        );
        if (index < 0) return { count: 0 };
        projectMembers.splice(index, 1);
        return { count: 1 };
      }),
      findFirst: vi.fn(async ({ where }: { where: { projectId: string; membershipId: string } }) =>
        projectMembers.find((item) => item.projectId === where.projectId && item.membershipId === where.membershipId) ?? null),
    },
    taskAssignment: {
      count: vi.fn(async ({ where }: { where: { projectMemberId: string; task: { is: { projectId: string; status: { not: string } } } } }) =>
        taskAssignments.filter((item) => item.projectMemberId === where.projectMemberId && item.projectId === where.task.is.projectId && item.status !== where.task.is.status.not).length),
      deleteMany: vi.fn(async ({ where }: { where: { projectMemberId: string; task: { is: { projectId: string; status: string } } } }) => {
        const matching = taskAssignments.filter((item) => item.projectMemberId === where.projectMemberId && item.projectId === where.task.is.projectId && item.status === where.task.is.status);
        for (const item of matching) taskAssignments.splice(taskAssignments.indexOf(item), 1);
        return { count: matching.length };
      }),
    },
  };

  const prisma = {
    project: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string; members?: { some: { membershipId: string } } } }) => {
        const project = projects.find((item) => item.id === where.id && item.organizationId === where.organizationId);
        if (!project || (where.members && !projectMembers.some((item) => item.projectId === project.id && item.membershipId === where.members?.some.membershipId))) return null;
        return { id: project.id, createdByMembershipId: project.createdByMembershipId };
      }),
    },
    projectMember: {
      findMany: vi.fn(async ({ where }: { where: { projectId: string; membership: { is: { organizationId: string } } } }) => projectMembers
        .filter((item) => item.projectId === where.projectId && memberships.some((candidate) => candidate.id === item.membershipId && candidate.organizationId === where.membership.is.organizationId))
        .map((item) => ({ ...item, membershipId: item.membershipId, membership: {
          id: item.membershipId,
          role: item.membershipId === membershipA ? "ADMIN" : "EMPLOYEE",
          user: { id: `user-${item.membershipId}`, name: `Member ${item.membershipId}`, email: `${item.membershipId}@example.test` },
        } }))),
    },
    membership: {
      findUnique: vi.fn(async ({ where }: { where: { userId_organizationId: { userId: string; organizationId: string } } }) => {
        const { userId, organizationId } = where.userId_organizationId;
        if (userId !== "user-a" || (organizationId === organizationA && options.organizationMember === false)) return null;
        return {
          id: membershipA,
          userId,
          organizationId,
          role: options.role ?? "ADMIN",
          organization: { id: organizationId, name: organizationId === organizationA ? "Acme" : "Beta" },
        };
      }),
    },
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>, _options?: unknown) => callback(tx)),
  };
  return { prisma, tx, projects, memberships, projectMembers, taskAssignments };
}

async function makeTestApp(prisma: object) {
  vi.resetModules();
  const [{ createProjectRouter }, { errorHandler }] = await Promise.all([
    import("../../src/modules/projects/project.routes.js"),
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
  app.use("/api/v1/organizations", createProjectRouter(prisma as never));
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

const pathFor = (projectId = projectA) => `/api/v1/organizations/${organizationA}/projects/${projectId}/members`;

describe("project membership management", () => {
  it("requires authentication and organization membership", async () => {
    const { prisma } = makePrisma({ organizationMember: false });
    const app = await makeTestApp(prisma);
    const path = pathFor();
    expect((await request(app).post(path).send({ membershipId: membershipB })).status).toBe(401);
    expect((await request(app).delete(`${path}/${membershipB}`)).status).toBe(401);

    const agent = await signedInAgent(app);
    const add = await agent.post(path).send({ membershipId: membershipB });
    const remove = await agent.delete(`${path}/${membershipB}`);
    expect(add.status).toBe(404);
    expect(remove.status).toBe(404);
    expect(add.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
  });

  it("lists only members of an accessible project with safe user and role fields", async () => {
    const { prisma } = makePrisma({
      projectMembers: [
        { id: "project-member-a", projectId: projectA, membershipId: membershipA, joinedAt: new Date("2026-01-01") },
        { id: "project-member-b", projectId: projectA, membershipId: membershipB, joinedAt: new Date("2026-01-02") },
        { id: "project-member-cross-org", projectId: projectA, membershipId: membershipC, joinedAt: new Date("2026-01-03") },
      ],
    });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).get(pathFor());
    expect(response.status).toBe(200);
    expect(response.body.data.members).toHaveLength(2);
    expect(response.body.data.members[0]).toMatchObject({
      id: "project-member-a", membershipId: membershipA, isProjectCreator: true,
      membership: { id: membershipA, role: "ADMIN", user: { name: expect.any(String), email: expect.any(String) } },
    });
    expect(response.body.data.members[1].isProjectCreator).toBe(false);
    expect(response.body.data.members[0].membership.user).not.toHaveProperty("passwordHash");
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: projectA, organizationId: organizationA } }));
    expect(prisma.projectMember.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { projectId: projectA, membership: { is: { organizationId: organizationA } } },
    }));
  });

  it("allows employees to see project members only after project membership is verified", async () => {
    const { prisma } = makePrisma({
      role: "EMPLOYEE",
      projectMembers: [{ id: "project-member-a", projectId: projectA, membershipId: membershipA, joinedAt: new Date() }],
    });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).get(pathFor());
    expect(response.status).toBe(200);
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: projectA, organizationId: organizationA, members: { some: { membershipId: membershipA } } },
    }));
  });

  it.each(["ADMIN", "TEAM_LEAD"] as const)("allows %s to add and remove same-organization members", async (role) => {
    const { prisma, tx, projectMembers } = makePrisma({ role });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const added = await agent.post(pathFor()).send({ membershipId: membershipB });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({
      status: "success",
      data: { projectMember: { membershipId: membershipB, id: expect.any(String), joinedAt: expect.any(String) } },
    });
    expect(added.body.data.projectMember).not.toHaveProperty("organizationId");
    expect(added.body.data.projectMember).not.toHaveProperty("role");
    expect(tx.projectMember.create).toHaveBeenCalledWith({
      data: { projectId: projectA, membershipId: membershipB },
      select: { id: true, membershipId: true, joinedAt: true },
    });
    expect(tx.activity.create).toHaveBeenNthCalledWith(1, { data: expect.objectContaining({
      action: "PROJECT_MEMBER_ADDED", organizationId: organizationA, actorUserId: "user-a",
      actorMembershipId: membershipA, projectId: projectA,
    }), select: { id: true } });

    const joinedAt = projectMembers[0].joinedAt;
    const removed = await agent.delete(`${pathFor()}/${membershipB}`);
    expect(removed.status).toBe(200);
    expect(removed.body).toEqual({ status: "success", data: { membershipId: membershipB } });
    expect(tx.projectMember.deleteMany).toHaveBeenCalledWith({
      where: { projectId: projectA, membershipId: membershipB },
    });
    expect(tx.activity.create).toHaveBeenNthCalledWith(2, { data: expect.objectContaining({
      action: "PROJECT_MEMBER_REMOVED", organizationId: organizationA, actorUserId: "user-a",
      actorMembershipId: membershipA, projectId: projectA,
    }), select: { id: true } });
    expect(tx.taskAssignment.count).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ projectMemberId: "project-member-1", task: { is: { projectId: projectA, status: { not: "DONE" } } } }),
    }));
    expect(joinedAt).toBeInstanceOf(Date);
    expect(projectMembers).toHaveLength(0);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "Serializable" });
  });

  it("blocks removing a member with an active task assignment", async () => {
    const { prisma, tx, projectMembers } = makePrisma({
      projectMembers: [{ id: "project-member-1", projectId: projectA, membershipId: membershipB, joinedAt: new Date() }],
      taskAssignments: [{ id: "assignment-1", projectId: projectA, projectMemberId: "project-member-1", status: "IN_PROGRESS" }],
    });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).delete(`${pathFor()}/${membershipB}`);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("PROJECT_MEMBER_HAS_ACTIVE_TASK_ASSIGNMENTS");
    expect(tx.taskAssignment.count).toHaveBeenCalled();
    expect(tx.projectMember.deleteMany).not.toHaveBeenCalled();
    expect(projectMembers).toHaveLength(1);
  });

  it("allows removing a member after their tasks are done and explicitly removes resolved assignment links", async () => {
    const { prisma, tx, projectMembers, taskAssignments } = makePrisma({
      projectMembers: [{ id: "project-member-1", projectId: projectA, membershipId: membershipB, joinedAt: new Date() }],
      taskAssignments: [{ id: "assignment-1", projectId: projectA, projectMemberId: "project-member-1", status: "DONE" }],
    });
    const app = await makeTestApp(prisma);
    const response = await (await signedInAgent(app)).delete(`${pathFor()}/${membershipB}`);

    expect(response.status).toBe(200);
    expect(tx.taskAssignment.deleteMany).toHaveBeenCalledWith({
      where: { projectMemberId: "project-member-1", task: { is: { projectId: projectA, status: "DONE" } } },
    });
    expect(taskAssignments).toHaveLength(0);
    expect(projectMembers).toHaveLength(0);
  });

  it("denies EMPLOYEE membership management", async () => {
    const { prisma, tx } = makePrisma({ role: "EMPLOYEE" });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const add = await agent.post(pathFor()).send({ membershipId: membershipB });
    const remove = await agent.delete(`${pathFor()}/${membershipB}`);
    expect(add.status).toBe(403);
    expect(remove.status).toBe(403);
    expect(add.body.error.code).toBe("FORBIDDEN");
    expect(tx.projectMember.create).not.toHaveBeenCalled();
    expect(tx.projectMember.deleteMany).not.toHaveBeenCalled();
    expect(tx.activity.create).not.toHaveBeenCalled();
  });

  it("hides unknown and cross-organization projects", async () => {
    const { prisma, tx } = makePrisma({ projects: [{ id: projectB, organizationId: organizationB, status: "ACTIVE", createdByMembershipId: membershipA }] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const crossOrg = await agent.post(pathFor(projectB)).send({ membershipId: membershipB });
    const unknown = await agent.delete(`${pathFor("ffffffff-ffff-4fff-8fff-ffffffffffff")}/${membershipB}`);
    expect(crossOrg.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(crossOrg.body.error.code).toBe("PROJECT_NOT_FOUND");
    expect(tx.projectMember.create).not.toHaveBeenCalled();
    expect(tx.projectMember.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects cross-organization or unknown membership IDs", async () => {
    const { prisma, tx } = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const crossOrgAdd = await agent.post(pathFor()).send({ membershipId: membershipC });
    const crossOrgRemove = await agent.delete(`${pathFor()}/${membershipC}`);
    const unknown = await agent.post(pathFor()).send({ membershipId: "ffffffff-ffff-4fff-8fff-ffffffffffff" });
    expect(crossOrgAdd.status).toBe(404);
    expect(crossOrgAdd.body.error.code).toBe("ORGANIZATION_MEMBERSHIP_NOT_FOUND");
    expect(crossOrgRemove.status).toBe(404);
    expect(crossOrgRemove.body.error.code).toBe("PROJECT_MEMBER_NOT_FOUND");
    expect(unknown.status).toBe(404);
    expect(tx.projectMember.create).not.toHaveBeenCalled();
  });

  it("validates UUIDs and rejects spoofed authority fields", async () => {
    const { prisma, tx } = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const invalidProject = await agent.post(pathFor("bad-id")).send({ membershipId: membershipB });
    const invalidMembership = await agent.delete(`${pathFor()}/bad-id`);
    const invalidBody = await agent.post(pathFor()).send({ membershipId: "bad-id" });
    const spoofed = await agent.post(pathFor()).send({
      membershipId: membershipB,
      organizationId: organizationB,
      role: "ADMIN",
      createdByMembershipId: membershipB,
    });
    expect(invalidProject.status).toBe(400);
    expect(invalidMembership.status).toBe(400);
    expect(invalidBody.status).toBe(400);
    expect(spoofed.status).toBe(400);
    expect(tx.projectMember.create).not.toHaveBeenCalled();
    expect(tx.projectMember.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects duplicate additions and prevents removing the creator", async () => {
    const { prisma, tx } = makePrisma({ projectMembers: [{
      id: "existing-link", projectId: projectA, membershipId: membershipB, joinedAt: new Date(),
    }] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const duplicate = await agent.post(pathFor()).send({ membershipId: membershipB });
    const creator = await agent.delete(`${pathFor()}/${membershipA}`);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("PROJECT_MEMBER_EXISTS");
    expect(creator.status).toBe(409);
    expect(creator.body.error.code).toBe("PROJECT_CREATOR_CANNOT_BE_REMOVED");
    expect(tx.projectMember.deleteMany).not.toHaveBeenCalled();
  });

  it.each(["ARCHIVED", "COMPLETED"] as const)("rejects membership changes on %s projects", async (status) => {
    const { prisma, tx } = makePrisma({
      projects: [{ id: projectA, organizationId: organizationA, status, createdByMembershipId: membershipA }],
      projectMembers: [{ id: "existing-link", projectId: projectA, membershipId: membershipB, joinedAt: new Date() }],
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const add = await agent.post(pathFor()).send({ membershipId: membershipB });
    const remove = await agent.delete(`${pathFor()}/${membershipB}`);
    expect(add.status).toBe(409);
    expect(remove.status).toBe(409);
    expect(add.body.error.code).toBe("PROJECT_NOT_ACTIVE");
    expect(tx.projectMember.create).not.toHaveBeenCalled();
    expect(tx.projectMember.deleteMany).not.toHaveBeenCalled();
  });

  it("routes Prisma failures through centralized error handling without exposing diagnostics", async () => {
    const { prisma, tx } = makePrisma();
    tx.projectMember.create.mockRejectedValue(new Error("private database diagnostic"));
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.post(pathFor()).send({ membershipId: membershipB });
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(response.body)).not.toContain("private database diagnostic");
  });

  it("does not add a membership if the transaction operation fails", async () => {
    const { prisma, tx, projectMembers } = makePrisma();
    tx.projectMember.create.mockRejectedValue(new Error("transaction failed"));
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.post(pathFor()).send({ membershipId: membershipB });
    expect(response.status).toBe(500);
    expect(projectMembers).toHaveLength(0);
  });
});
