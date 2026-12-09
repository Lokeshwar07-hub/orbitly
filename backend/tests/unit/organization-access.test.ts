import express from "express";
import session from "express-session";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const testDatabaseUrl = "postgresql://test:dummy@localhost:5432/orbitly_test";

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

function makePrisma() {
  return {
    membership: {
      create: vi.fn(async () => ({ id: "membership-new", role: "ADMIN" })),
      findMany: vi.fn(async () => [] as unknown[]),
      findUnique: vi.fn(async () => null as unknown),
    },
    organization: { create: vi.fn(async () => ({ id: "organization-new", name: "Acme" })) },
    $transaction: vi.fn(async (callback: (transaction: object) => unknown) => callback({
      membership: { create: vi.fn(async () => ({ id: "membership-new", role: "ADMIN" })) },
      organization: { create: vi.fn(async () => ({ id: "organization-new", name: "Acme" })) },
    })),
  };
}

async function loadAuthorizationModules() {
  vi.resetModules();
  const [{ createOrganizationRouter }, { requireOrganizationMembership }, { errorHandler }] = await Promise.all([
    import("../../src/modules/organizations/organization.routes.js"),
    import("../../src/middleware/organization-membership.middleware.js"),
    import("../../src/middleware/error.middleware.js"),
  ]);
  return { createOrganizationRouter, requireOrganizationMembership, errorHandler };
}

async function makeTestApp(prisma: object) {
  const { createOrganizationRouter, errorHandler } = await loadAuthorizationModules();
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
    req.session.save((error) => {
      if (error) return next(error);
      res.status(204).end();
    });
  });
  app.use("/api/v1/organizations", createOrganizationRouter(prisma as never));
  app.use(errorHandler);
  return app;
}

async function signedInAgent(app: express.Express, userId = "user-a") {
  const agent = request.agent(app);
  const signIn = await agent.get(`/__test/login/${userId}`);
  expect(signIn.status).toBe(204);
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

describe("organization membership access", () => {
  it("creates an organization and ADMIN membership atomically from the session user", async () => {
    const prisma = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app, "trusted-user");
    const response = await agent.post("/api/v1/organizations").send({ name: "  Acme  " });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({ status: "success", data: { organization: { id: "organization-new", name: "Acme", membershipId: "membership-new", role: "ADMIN" } } });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    const tx = prisma.$transaction.mock.calls[0][0];
    const transaction = await prisma.$transaction.mock.results[0].value;
    expect(transaction).toBeDefined();
    expect(tx).toBeTypeOf("function");
  });

  it("rejects client-supplied role or creator fields", async () => {
    const prisma = makePrisma(); const app = await makeTestApp(prisma); const agent = await signedInAgent(app, "trusted-user");
    const response = await agent.post("/api/v1/organizations").send({ name: "Acme", role: "ADMIN", userId: "attacker" });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([{}, { name: "x" }, { name: "x".repeat(81) }, { name: "   " }])("rejects invalid organization names", async (body) => {
    const prisma = makePrisma(); const app = await makeTestApp(prisma); const agent = await signedInAgent(app);
    const response = await agent.post("/api/v1/organizations").send(body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("requires authentication to create an organization", async () => {
    const prisma = makePrisma(); const app = await makeTestApp(prisma);
    const response = await request(app).post("/api/v1/organizations").send({ name: "Acme" });
    expect(response.status).toBe(401);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an unauthenticated organization list request", async () => {
    const prisma = makePrisma();
    const app = await makeTestApp(prisma);
    const response = await request(app).get("/api/v1/organizations");

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ status: "error", error: { code: "UNAUTHENTICATED" } });
    expect(prisma.membership.findMany).not.toHaveBeenCalled();
  });

  it("returns only the authenticated user's organizations and their membership roles", async () => {
    const prisma = makePrisma();
    prisma.membership.findMany.mockResolvedValue([
      { id: "membership-a", role: "ADMIN", organization: { id: "org-a", name: "Acme", secret: "not returned" } },
      { id: "membership-b", role: "EMPLOYEE", organization: { id: "org-b", name: "Beta" } },
    ]);
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get("/api/v1/organizations");

    expect(response.status).toBe(200);
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "user-a" },
    }));
    expect(response.body).toEqual({
      status: "success",
      data: {
        organizations: [
          { id: "org-a", name: "Acme", membershipId: "membership-a", role: "ADMIN" },
          { id: "org-b", name: "Beta", membershipId: "membership-b", role: "EMPLOYEE" },
        ],
      },
    });
  });

  it("reads an organization through the caller's compound membership", async () => {
    const prisma = makePrisma();
    prisma.membership.findUnique.mockResolvedValue({
      id: "membership-a",
      userId: "user-a",
      organizationId: "11111111-1111-4111-8111-111111111111",
      role: "TEAM_LEAD",
      organization: { id: "11111111-1111-4111-8111-111111111111", name: "Acme", privateData: "not returned" },
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get("/api/v1/organizations/11111111-1111-4111-8111-111111111111");

    expect(response.status).toBe(200);
    expect(prisma.membership.findUnique).toHaveBeenCalledWith({
      where: { userId_organizationId: { userId: "user-a", organizationId: "11111111-1111-4111-8111-111111111111" } },
      select: expect.objectContaining({ organization: { select: { id: true, name: true } } }),
    });
    expect(response.body).toEqual({
      status: "success",
      data: {
        organization: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Acme",
          membershipId: "membership-a",
          role: "TEAM_LEAD",
        },
      },
    });
  });

  it.each(["ADMIN", "TEAM_LEAD", "EMPLOYEE"])("allows %s members to read their own organization", async (role) => {
    const prisma = makePrisma();
    prisma.membership.findUnique.mockResolvedValue({
      id: "membership-a",
      userId: "user-a",
      organizationId: "11111111-1111-4111-8111-111111111111",
      role,
      organization: { id: "11111111-1111-4111-8111-111111111111", name: "Acme" },
    });
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get("/api/v1/organizations/11111111-1111-4111-8111-111111111111");

    expect(response.status).toBe(200);
    expect(response.body.data.organization.role).toBe(role);
  });

  it("returns the same 404 for a non-member and an unknown organization", async () => {
    const prisma = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);

    for (const id of ["22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333"]) {
      const response = await agent.get(`/api/v1/organizations/${id}`);
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ status: "error", error: { code: "ORGANIZATION_NOT_FOUND" } });
    }
  });

  it("rejects an invalid organization ID before querying Prisma", async () => {
    const prisma = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get("/api/v1/organizations/not-a-uuid");

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ status: "error", error: { code: "VALIDATION_ERROR" } });
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
  });

  it("does not trust organization IDs or roles supplied in the request body", async () => {
    const prisma = makePrisma();
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent
      .get("/api/v1/organizations/44444444-4444-4444-8444-444444444444")
      .send({ organizationId: "55555555-5555-4555-8555-555555555555", role: "ADMIN" });

    expect(response.status).toBe(404);
    expect(prisma.membership.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_organizationId: { userId: "user-a", organizationId: "44444444-4444-4444-8444-444444444444" } },
    }));
  });

  it("stops downstream handlers when membership is denied", async () => {
    const prisma = makePrisma();
    const { requireOrganizationMembership, errorHandler } = await loadAuthorizationModules();
    const app = express();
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
    let downstreamRan = false;
    app.get("/organizations/:organizationId", requireOrganizationMembership(prisma as never), (_req, res) => {
      downstreamRan = true;
      res.status(200).end();
    });
    app.use(errorHandler);
    const agent = await signedInAgent(app);

    const response = await agent.get("/organizations/66666666-6666-4666-8666-666666666666");
    expect(response.status).toBe(404);
    expect(downstreamRan).toBe(false);
  });

  it("passes Prisma failures through centralized error handling without leaking details", async () => {
    const prisma = makePrisma();
    prisma.membership.findMany.mockRejectedValue(new Error("sensitive database diagnostic"));
    const app = await makeTestApp(prisma);
    const agent = await signedInAgent(app);
    const response = await agent.get("/api/v1/organizations");

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      status: "error",
      error: { code: "INTERNAL_SERVER_ERROR", message: "An unexpected error occurred." },
    });
    expect(JSON.stringify(response.body)).not.toContain("sensitive database diagnostic");
  });
});
