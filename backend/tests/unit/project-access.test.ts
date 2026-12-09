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

type ProjectFixture = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  startDate: Date | null;
  dueDate: Date | null;
  organizationId: string;
  createdByMembershipId: string;
  createdAt: Date;
  updatedAt: Date;
  memberIds?: string[];
};

function makeProject(id: string, orgId = organizationA, memberIds: string[] = []): ProjectFixture {
  const now = new Date("2026-01-01T00:00:00.000Z");
  return {
    id,
    name: `Project ${id.slice(0, 4)}`,
    description: null,
    status: "ACTIVE",
    startDate: null,
    dueDate: null,
    organizationId: orgId,
    createdByMembershipId: membershipA,
    createdAt: now,
    updatedAt: now,
    memberIds,
  };
}

function selectedProject(project: ProjectFixture) {
  const {
    memberIds: _memberIds,
    createdByMembershipId: _createdByMembershipId,
    ...selected
  } = project;
  return selected;
}

type MakePrismaOptions = {
  role?: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE";
  isOrganizationMember?: boolean;
  projects?: ProjectFixture[];
  failProjectMemberCreate?: boolean;
};

function makePrisma(options: MakePrismaOptions = {}) {
  const role = options.role ?? "ADMIN";
  const isOrganizationMember = options.isOrganizationMember ?? true;
  const committed = { projects: [] as ProjectFixture[], projectMembers: [] as Array<{ projectId: string; membershipId: string }> };
  const pending = { projects: [] as ProjectFixture[], projectMembers: [] as Array<{ projectId: string; membershipId: string }> };

  const organizationMembership = (orgId: string) => ({
    id: membershipA,
    userId: "user-a",
    organizationId: orgId,
    role,
    organization: { id: orgId, name: orgId === organizationA ? "Acme" : "Beta" },
  });

  const tx: Record<string, any> = {
    activity: { create: vi.fn(async () => ({ id: "activity-id" })) },
    membership: {
      findUnique: vi.fn(async ({ where }: { where: { userId_organizationId: { userId: string; organizationId: string } } }) => {
        const key = where.userId_organizationId;
        if (key.userId !== "user-a" || (key.organizationId === organizationA && !isOrganizationMember)) return null;
        return organizationMembership(key.organizationId);
      }),
    },
    project: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const now = new Date("2026-02-01T00:00:00.000Z");
        const created = {
          id: projectA,
          name: data.name as string,
          description: (data.description as string | null | undefined) ?? null,
          status: "ACTIVE",
          startDate: (data.startDate as Date | null | undefined) ?? null,
          dueDate: (data.dueDate as Date | null | undefined) ?? null,
          organizationId: data.organizationId as string,
          createdByMembershipId: data.createdByMembershipId as string,
          createdAt: now,
          updatedAt: now,
        };
        pending.projects.push(created);
        const { createdByMembershipId: _createdByMembershipId, ...selected } = created;
        return selected;
      }),
    },
    projectMember: {
      create: vi.fn(async ({ data }: { data: { projectId: string; membershipId: string } }) => {
        if (options.failProjectMemberCreate) throw new Error("project member write failed");
        pending.projectMembers.push(data);
        return { id: "project-member-id" };
      }),
    },
  };

  const prisma = {
    membership: {
      findUnique: vi.fn(async ({ where }: { where: { userId_organizationId: { userId: string; organizationId: string } } }) => {
        const { userId, organizationId } = where.userId_organizationId;
        if (userId !== "user-a" || (organizationId === organizationA && !isOrganizationMember)) return null;
        return organizationMembership(organizationId);
      }),
    },
    project: {
      findMany: vi.fn(async ({ where }: { where: { organizationId: string; members?: { some: { membershipId: string } } } }) => {
        return (options.projects ?? []).filter((project) =>
          project.organizationId === where.organizationId &&
          (!where.members || project.memberIds?.includes(where.members.some.membershipId)),
        ).map(selectedProject);
      }),
      findFirst: vi.fn(async ({ where }: { where: { id: string; organizationId: string; members?: { some: { membershipId: string } } } }) => {
        const project = (options.projects ?? []).find((project) =>
          project.id === where.id && project.organizationId === where.organizationId &&
          (!where.members || project.memberIds?.includes(where.members.some.membershipId)),
        );
        return project ? selectedProject(project) : null;
      }),
      updateMany: vi.fn(async ({ where, data }: {
        where: { id: string; organizationId: string; status?: string | { not: string } };
        data: Record<string, unknown>;
      }) => {
        const project = (options.projects ?? []).find((project) =>
          project.id === where.id && project.organizationId === where.organizationId &&
          (!where.status || (typeof where.status === "string"
            ? project.status === where.status
            : project.status !== where.status.not)),
        );
        if (!project) return { count: 0 };
        Object.assign(project, data);
        return { count: 1 };
      }),
    },
    activity: tx.activity,
    $transaction: vi.fn(async (callback: (transaction: typeof tx) => Promise<unknown>) => {
      pending.projects = [];
      pending.projectMembers = [];
      const result = await callback(tx);
      committed.projects.push(...pending.projects);
      committed.projectMembers.push(...pending.projectMembers);
      return result;
    }),
  };
  tx.project.findFirst = prisma.project.findFirst;
  tx.project.updateMany = prisma.project.updateMany;

  return { prisma, tx, committed };
}

async function loadModules() {
  vi.resetModules();
  const [{ createProjectRouter }, { errorHandler }] = await Promise.all([
    import("../../src/modules/projects/project.routes.js"),
    import("../../src/middleware/error.middleware.js"),
  ]);
  return { createProjectRouter, errorHandler };
}

async function makeTestApp(prisma: object) {
  const { createProjectRouter, errorHandler } = await loadModules();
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

async function signedInAgent(app: express.Express, userId = "user-a") {
  const agent = request.agent(app);
  const response = await agent.get(`/__test/login/${userId}`);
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

describe("project authorization", () => {
  it("returns 401 for unauthenticated project requests", async () => {
    const { prisma } = makePrisma();
    const app = await makeTestApp(prisma);
    const response = await request(app).get(`/api/v1/organizations/${organizationA}/projects`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
    const patch = await request(app).patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send({ name: "No session" });
    expect(patch.status).toBe(401);
  });

  it("denies organization non-members before project access", async () => {
    const { prisma } = makePrisma({ isOrganizationMember: false });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get(`/api/v1/organizations/${organizationA}/projects`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(prisma.project.findMany).not.toHaveBeenCalled();
    const patch = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send({ name: "No membership" });
    expect(patch.status).toBe(404);
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it.each(["ADMIN", "TEAM_LEAD"] as const)("lets %s create, list, and read organization projects", async (role) => {
    const { prisma, tx, committed } = makePrisma({ role, projects: [makeProject(projectA), makeProject(projectB)] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const create = await agent.post(`/api/v1/organizations/${organizationA}/projects`).send({
      name: "New project",
      description: "A scoped project",
      organizationId: organizationB,
      createdByMembershipId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      role: "EMPLOYEE",
    });
    expect(create.status).toBe(201);
    expect(create.body.data.project.organizationId).toBe(organizationA);
    expect(create.body.data.project).not.toHaveProperty("createdByMembershipId");
    expect(create.body.data.project).not.toHaveProperty("members");
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.project.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        organizationId: organizationA,
        createdByMembershipId: membershipA,
        name: "New project",
      }),
    }));
    expect(tx.projectMember.create).toHaveBeenCalledWith({
      data: { projectId: projectA, membershipId: membershipA },
      select: { id: true },
    });
    expect(tx.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      action: "PROJECT_CREATED", organizationId: organizationA, actorUserId: "user-a",
      actorMembershipId: membershipA, projectId: projectA, details: { name: "New project" },
    }), select: { id: true } });
    expect(committed.projects).toHaveLength(1);
    expect(committed.projectMembers).toEqual([{ projectId: projectA, membershipId: membershipA }]);

    const list = await agent.get(`/api/v1/organizations/${organizationA}/projects`);
    expect(list.status).toBe(200);
    expect(list.body.data.projects).toHaveLength(2);
    expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: organizationA },
    }));

    const read = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectB}`);
    expect(read.status).toBe(200);
    expect(read.body.data.project.id).toBe(projectB);
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: projectB, organizationId: organizationA },
    }));
  });

  it("rejects EMPLOYEE project creation even if the body claims ADMIN", async () => {
    const { prisma, tx } = makePrisma({ role: "EMPLOYEE" });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.post(`/api/v1/organizations/${organizationA}/projects`).send({
      name: "Not allowed",
      role: "ADMIN",
      createdByMembershipId: membershipA,
    });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.project.create).not.toHaveBeenCalled();
    expect(tx.activity.create).not.toHaveBeenCalled();
  });

  it("lists EMPLOYEE projects only through their own ProjectMember link", async () => {
    const { prisma } = makePrisma({
      role: "EMPLOYEE",
      projects: [
        makeProject(projectA, organizationA, [membershipA]),
        makeProject(projectB, organizationA, ["eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"]),
        makeProject("ffffffff-ffff-4fff-8fff-ffffffffffff", organizationB, [membershipA]),
      ],
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get(`/api/v1/organizations/${organizationA}/projects`);

    expect(response.status).toBe(200);
    expect(response.body.data.projects.map((project: { id: string }) => project.id)).toEqual([projectA]);
    expect(response.body.data.projects[0]).not.toHaveProperty("memberIds");
    expect(prisma.project.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { organizationId: organizationA, members: { some: { membershipId: membershipA } } },
    }));
  });

  it("hides same-organization projects from employees without ProjectMember access", async () => {
    const { prisma } = makePrisma({ role: "EMPLOYEE", projects: [makeProject(projectA)] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("PROJECT_NOT_FOUND");
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: projectA, organizationId: organizationA, members: { some: { membershipId: membershipA } } },
    }));
  });

  it("returns 404 for a project from another organization", async () => {
    const { prisma } = makePrisma({ role: "ADMIN", projects: [makeProject(projectB, organizationB)] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectB}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("PROJECT_NOT_FOUND");
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: projectB, organizationId: organizationA },
    }));
  });

  it("rejects invalid organization and project IDs before project queries", async () => {
    const { prisma } = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const badOrganization = await agent.get("/api/v1/organizations/not-a-uuid/projects");
    expect(badOrganization.status).toBe(400);
    expect(prisma.project.findMany).not.toHaveBeenCalled();

    const badProject = await agent.get(`/api/v1/organizations/${organizationA}/projects/not-a-uuid`);
    expect(badProject.status).toBe(400);
    expect(badProject.body.error.code).toBe("VALIDATION_ERROR");
    expect(prisma.project.findFirst).not.toHaveBeenCalled();
  });

  it("rejects invalid project input and ignores client authorization fields", async () => {
    const { prisma, tx } = makePrisma({ role: "ADMIN" });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.post(`/api/v1/organizations/${organizationA}/projects`).send({
      name: "   ",
      organizationId: organizationB,
      createdByMembershipId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      role: "EMPLOYEE",
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(tx.project.create).not.toHaveBeenCalled();
  });

  it("rejects a project whose start date is after its due date and allows null dates", async () => {
    const { prisma, tx } = makePrisma({ role: "ADMIN" });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const reversed = await agent.post(`/api/v1/organizations/${organizationA}/projects`).send({
      name: "Invalid dates",
      startDate: "2026-03-02T00:00:00.000Z",
      dueDate: "2026-03-01T00:00:00.000Z",
    });

    expect(reversed.status).toBe(400);
    expect(reversed.body.error.message).toBe("Start date must be on or before the due date.");
    expect(tx.project.create).not.toHaveBeenCalled();

    const noDates = await agent.post(`/api/v1/organizations/${organizationA}/projects`).send({
      name: "Dates omitted",
      startDate: null,
      dueDate: null,
    });
    expect(noDates.status).toBe(201);
    expect(noDates.body.data.project.startDate).toBeNull();
    expect(noDates.body.data.project.dueDate).toBeNull();
  });

  it("rolls back project creation when creator ProjectMember creation fails", async () => {
    const { prisma, committed } = makePrisma({ failProjectMemberCreate: true });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.post(`/api/v1/organizations/${organizationA}/projects`).send({ name: "Atomic project" });

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(committed.projects).toHaveLength(0);
    expect(committed.projectMembers).toHaveLength(0);
  });

  it("uses centralized error handling for Prisma failures", async () => {
    const { prisma } = makePrisma();
    prisma.project.findMany.mockRejectedValue(new Error("private database failure"));
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get(`/api/v1/organizations/${organizationA}/projects`);

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(response.body)).not.toContain("private database failure");
  });

  it.each(["ADMIN", "TEAM_LEAD"] as const)("allows %s to update only approved fields", async (role) => {
    const project = makeProject(projectA);
    const { prisma } = makePrisma({ role, projects: [project] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send({
      name: "Updated name",
      description: null,
      startDate: "2026-03-01T00:00:00.000Z",
      dueDate: null,
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "success",
      data: { project: { id: projectA, name: "Updated name", description: null, organizationId: organizationA } },
    });
    expect(response.body.data.project.createdByMembershipId).toBeUndefined();
    expect(response.body.data.project).not.toHaveProperty("members");
    expect(response.body.data.project.startDate).toBe("2026-03-01T00:00:00.000Z");
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: projectA, organizationId: organizationA },
    }));
    expect(prisma.project.updateMany).toHaveBeenCalledWith({
      where: { id: projectA, organizationId: organizationA, status: { not: "ARCHIVED" } },
      data: {
        name: "Updated name",
        description: null,
        startDate: new Date("2026-03-01T00:00:00.000Z"),
        dueDate: null,
      },
    });
    expect(prisma.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      action: "PROJECT_UPDATED", organizationId: organizationA, actorUserId: "user-a",
      actorMembershipId: membershipA, projectId: projectA,
      details: { fields: ["name", "description", "startDate", "dueDate"] },
    }), select: { id: true } });
  });

  it("rejects reversed update dates, including a date that conflicts with the persisted counterpart", async () => {
    const project = { ...makeProject(projectA), dueDate: new Date("2026-03-01T00:00:00.000Z") };
    const { prisma } = makePrisma({ role: "ADMIN", projects: [project] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const bothDates = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send({
      startDate: "2026-03-02T00:00:00.000Z",
      dueDate: "2026-03-01T00:00:00.000Z",
    });
    expect(bothDates.status).toBe(400);
    expect(bothDates.body.error.message).toBe("Start date must be on or before the due date.");

    const existingDueDate = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send({
      startDate: "2026-03-02T00:00:00.000Z",
    });
    expect(existingDueDate.status).toBe(400);
    expect(existingDueDate.body.error.message).toBe("Start date must be on or before the due date.");
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
    expect(prisma.activity.create).not.toHaveBeenCalled();
  });

  it("rejects EMPLOYEE updates even when the project is visible to them", async () => {
    const { prisma } = makePrisma({ role: "EMPLOYEE", projects: [makeProject(projectA, organizationA, [membershipA])] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send({ name: "Denied" });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(prisma.project.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: projectA, organizationId: organizationA, members: { some: { membershipId: membershipA } } },
    }));
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
    expect(prisma.activity.create).not.toHaveBeenCalled();
  });

  it("returns the same 404 for cross-organization and unknown project IDs", async () => {
    const { prisma } = makePrisma({ role: "ADMIN", projects: [makeProject(projectB, organizationB)] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    for (const id of [projectB, "ffffffff-ffff-4fff-8fff-ffffffffffff"]) {
      const response = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${id}`).send({ name: "Hidden" });
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("PROJECT_NOT_FOUND");
    }
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("rejects archived projects as read-only", async () => {
    const archivedProject = { ...makeProject(projectA), status: "ARCHIVED" };
    const { prisma } = makePrisma({ role: "ADMIN", projects: [archivedProject] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send({ name: "No change" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("PROJECT_ARCHIVED");
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("rejects invalid and empty update bodies, including spoofed authority fields", async () => {
    const { prisma } = makePrisma({ role: "ADMIN", projects: [makeProject(projectA)] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const bodies = [
      {},
      { name: "   " },
      { name: "Valid", organizationId: organizationB },
      { name: "Valid", createdByMembershipId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
      { name: "Valid", role: "ADMIN" },
      { name: "Valid", status: "ACTIVE" },
      { name: "Valid", projectMembers: [] },
    ];

    for (const body of bodies) {
      const response = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send(body);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("rejects invalid organization and project UUIDs", async () => {
    const { prisma } = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const invalidOrganization = await agent.patch("/api/v1/organizations/bad-id/projects/" + projectA).send({ name: "x" });
    expect(invalidOrganization.status).toBe(400);
    const invalidProject = await agent.patch(`/api/v1/organizations/${organizationA}/projects/bad-id`).send({ name: "x" });
    expect(invalidProject.status).toBe(400);
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("routes Prisma update errors through centralized error handling", async () => {
    const { prisma } = makePrisma({ role: "ADMIN", projects: [makeProject(projectA)] });
    prisma.project.updateMany.mockRejectedValue(new Error("private update diagnostic"));
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.patch(`/api/v1/organizations/${organizationA}/projects/${projectA}`).send({ name: "Updated" });

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(response.body)).not.toContain("private update diagnostic");
  });

  it.each(["ADMIN", "TEAM_LEAD"] as const)("allows %s to archive, read, list, and restore a project", async (role) => {
    const project = makeProject(projectA);
    const { prisma } = makePrisma({ role, projects: [project] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const archive = await agent.post(`/api/v1/organizations/${organizationA}/projects/${projectA}/archive`).send({
      organizationId: organizationB,
      createdByMembershipId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      role: "EMPLOYEE",
      status: "ACTIVE",
    });
    expect(archive.status).toBe(200);
    expect(archive.body.data.project.status).toBe("ARCHIVED");
    expect(archive.body.data.project).not.toHaveProperty("createdByMembershipId");
    expect(archive.body.data.project).not.toHaveProperty("members");
    expect(prisma.project.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: projectA, organizationId: organizationA, status: "ACTIVE" },
      data: { status: "ARCHIVED" },
    });
    expect(prisma.activity.create).toHaveBeenNthCalledWith(1, { data: expect.objectContaining({
      action: "PROJECT_ARCHIVED", organizationId: organizationA, actorUserId: "user-a",
      actorMembershipId: membershipA, projectId: projectA,
    }), select: { id: true } });

    const list = await agent.get(`/api/v1/organizations/${organizationA}/projects`);
    expect(list.status).toBe(200);
    expect(list.body.data.projects).toHaveLength(1);
    expect(list.body.data.projects[0].status).toBe("ARCHIVED");

    const read = await agent.get(`/api/v1/organizations/${organizationA}/projects/${projectA}`);
    expect(read.status).toBe(200);
    expect(read.body.data.project.status).toBe("ARCHIVED");

    const restore = await agent.post(`/api/v1/organizations/${organizationA}/projects/${projectA}/restore`).send({
      status: "ARCHIVED",
      organizationId: organizationB,
    });
    expect(restore.status).toBe(200);
    expect(restore.body.data.project.status).toBe("ACTIVE");
    expect(prisma.project.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: projectA, organizationId: organizationA, status: "ARCHIVED" },
      data: { status: "ACTIVE" },
    });
    expect(prisma.activity.create).toHaveBeenNthCalledWith(2, { data: expect.objectContaining({
      action: "PROJECT_RESTORED", organizationId: organizationA, actorUserId: "user-a",
      actorMembershipId: membershipA, projectId: projectA,
    }), select: { id: true } });
  });

  it("requires authentication and organization membership for archive and restore", async () => {
    const { prisma } = makePrisma({ isOrganizationMember: false });
    const app = await makeTestApp(prisma);
    const projectPath = `/api/v1/organizations/${organizationA}/projects/${projectA}`;
    const unauthArchive = await request(app).post(`${projectPath}/archive`);
    const unauthRestore = await request(app).post(`${projectPath}/restore`);
    expect(unauthArchive.status).toBe(401);
    expect(unauthRestore.status).toBe(401);

    const agent = await signedInAgent(app);
    const deniedArchive = await agent.post(`${projectPath}/archive`);
    const deniedRestore = await agent.post(`${projectPath}/restore`);
    expect(deniedArchive.status).toBe(404);
    expect(deniedRestore.status).toBe(404);
    expect(deniedArchive.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(deniedRestore.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("denies EMPLOYEE archive and restore", async () => {
    const { prisma } = makePrisma({ role: "EMPLOYEE", projects: [makeProject(projectA, organizationA, [membershipA])] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const projectPath = `/api/v1/organizations/${organizationA}/projects/${projectA}`;

    const archive = await agent.post(`${projectPath}/archive`);
    const restore = await agent.post(`${projectPath}/restore`);
    expect(archive.status).toBe(403);
    expect(restore.status).toBe(403);
    expect(archive.body.error.code).toBe("FORBIDDEN");
    expect(restore.body.error.code).toBe("FORBIDDEN");
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("returns 404 for unknown and cross-organization archive or restore targets", async () => {
    const { prisma } = makePrisma({ role: "ADMIN", projects: [makeProject(projectB, organizationB)] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const ids = [projectB, "ffffffff-ffff-4fff-8fff-ffffffffffff"];

    for (const id of ids) {
      const archive = await agent.post(`/api/v1/organizations/${organizationA}/projects/${id}/archive`);
      const restore = await agent.post(`/api/v1/organizations/${organizationA}/projects/${id}/restore`);
      expect(archive.status).toBe(404);
      expect(restore.status).toBe(404);
      expect(archive.body.error.code).toBe("PROJECT_NOT_FOUND");
      expect(restore.body.error.code).toBe("PROJECT_NOT_FOUND");
    }
    expect(prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("rejects repeated transitions with a consistent conflict response", async () => {
    const archivedProject = { ...makeProject(projectA), status: "ARCHIVED" };
    const { prisma } = makePrisma({ role: "ADMIN", projects: [archivedProject] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const projectPath = `/api/v1/organizations/${organizationA}/projects/${projectA}`;

    const archiveAgain = await agent.post(`${projectPath}/archive`);
    expect(archiveAgain.status).toBe(409);
    expect(archiveAgain.body.error.code).toBe("PROJECT_STATUS_CONFLICT");
    expect(prisma.project.updateMany).not.toHaveBeenCalled();

    const activeProject = { ...makeProject(projectB), status: "ACTIVE" };
    const activeDb = makePrisma({ role: "TEAM_LEAD", projects: [activeProject] });
    const activeApp = await makeTestApp(activeDb.prisma);
    const activeAgent = await signedInAgent(activeApp);
    const restoreActive = await activeAgent.post(`/api/v1/organizations/${organizationA}/projects/${projectB}/restore`);
    expect(restoreActive.status).toBe(409);
    expect(restoreActive.body.error.code).toBe("PROJECT_STATUS_CONFLICT");
    expect(activeDb.prisma.project.updateMany).not.toHaveBeenCalled();
  });

  it("does not overwrite a status that changed concurrently", async () => {
    const project = makeProject(projectA);
    const { prisma } = makePrisma({ role: "ADMIN", projects: [project] });
    prisma.project.updateMany.mockImplementation(async () => {
      project.status = "ARCHIVED";
      return { count: 0 };
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.post(`/api/v1/organizations/${organizationA}/projects/${projectA}/archive`);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("PROJECT_STATUS_CONFLICT");
    expect(project.status).toBe("ARCHIVED");
  });

  it("validates UUIDs and routes transition Prisma errors through centralized handling", async () => {
    const { prisma } = makePrisma({ role: "ADMIN", projects: [makeProject(projectA)] });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    const invalidOrganization = await agent.post(`/api/v1/organizations/bad-id/projects/${projectA}/archive`);
    const invalidProject = await agent.post(`/api/v1/organizations/${organizationA}/projects/bad-id/restore`);
    expect(invalidOrganization.status).toBe(400);
    expect(invalidProject.status).toBe(400);
    expect(prisma.project.updateMany).not.toHaveBeenCalled();

    prisma.project.updateMany.mockRejectedValue(new Error("private status diagnostic"));
    const failure = await agent.post(`/api/v1/organizations/${organizationA}/projects/${projectA}/archive`);
    expect(failure.status).toBe(500);
    expect(failure.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(failure.body)).not.toContain("private status diagnostic");
  });
});
