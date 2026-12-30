import request from "supertest";
import argon2 from "argon2";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const safeTestUrl = "postgresql://test:dummy@localhost:5432/orbitly_test";
const allowedOrigin = "https://ui.orbitly.test";

const mockState = vi.hoisted(() => ({
  sessions: new Map<string, Record<string, unknown>>(),
  passwordHash: "",
}));

vi.mock("../../src/lib/prisma.js", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(async ({ where }: { where: { email?: string; id?: string } }) => {
        if (where.email) {
          return {
            id: "user-1",
            name: "Ada",
            email: "ada@example.com",
            passwordHash: mockState.passwordHash,
          };
        }
        if (where.id) {
          return {
            id: "user-1",
            name: "Ada",
            email: "ada@example.com",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            memberships: [],
          };
        }
        return null;
      }),
      create: vi.fn(async () => ({
        id: "user-2",
        name: "Grace",
        email: "grace@example.com",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      })),
    },
  },
}));

vi.mock("../../src/lib/prisma-session-store.js", async () => {
  const { default: session } = await import("express-session");
  class MockSessionStore extends session.Store {
    override get(sid: string, callback: (error: unknown, value?: import("express-session").SessionData | null) => void) {
      callback(null, (mockState.sessions.get(sid) as import("express-session").SessionData | undefined) ?? null);
    }
    override set(sid: string, value: import("express-session").SessionData, callback?: (error?: unknown) => void) {
      mockState.sessions.set(sid, { ...value });
      callback?.();
    }
    override destroy(sid: string, callback?: (error?: unknown) => void) {
      mockState.sessions.delete(sid);
      callback?.();
    }
    override touch(_sid: string, _value: import("express-session").SessionData, callback?: () => void) {
      callback?.();
    }
  }
  return { PrismaSessionStore: MockSessionStore };
});

async function loadApp() {
  vi.resetModules();
  return (await import("../../src/app.js")).app;
}

async function csrfCredentials(app: import("express").Express) {
  const agent = request.agent(app);
  const response = await agent.get("/api/v1/auth/csrf");
  return { agent, response, token: response.body.data.csrfToken as string };
}

beforeEach(async () => {
  vi.unstubAllEnvs();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("TEST_DATABASE_URL", safeTestUrl);
  vi.stubEnv("SESSION_SECRET", "unit-test-session-secret-with-32-bytes-minimum");
  vi.stubEnv("TRUST_PROXY_HOPS", "1");
  vi.stubEnv("CORS_ORIGINS", allowedOrigin);
  vi.stubEnv("DOTENV_CONFIG_PATH", "C:/orbitly-test-only/no-env-file");
  mockState.sessions.clear();
  mockState.passwordHash = await argon2.hash("correct passphrase", { type: argon2.argon2id });
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("session CSRF protection", () => {
  it("generates and persists a base64url token in the server-side session", async () => {
    const app = await loadApp();
    const { response, token } = await csrfCredentials(app);

    expect(response.status).toBe(200);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect([...mockState.sessions.values()].some((value) => value.csrfToken === token)).toBe(true);
    expect(response.headers["set-cookie"]?.[0]).toContain("HttpOnly");
  });

  it("accepts a matching token with an allowed origin", async () => {
    const app = await loadApp();
    const { agent, token } = await csrfCredentials(app);
    const response = await agent.post("/api/v1/auth/logout")
      .set("Origin", allowedOrigin)
      .set("X-CSRF-Token", token);
    expect(response.status).toBe(200);
  });

  it.each([
    ["missing token", undefined],
    ["invalid token", "invalid-token"],
  ])("rejects %s", async (_description, token) => {
    const app = await loadApp();
    const { agent } = await csrfCredentials(app);
    const response = await agent.post("/api/v1/auth/logout")
      .set("Origin", allowedOrigin)
      .set("X-CSRF-Token", token ?? "");
    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ status: "error", error: { code: "CSRF_INVALID" } });
  });

  it("protects registration, login, and logout before their controllers run", async () => {
    const app = await loadApp();
    const { agent } = await csrfCredentials(app);
    const attempts = await Promise.all([
      agent.post("/api/v1/auth/register").set("Origin", allowedOrigin).send({}),
      agent.post("/api/v1/auth/login").set("Origin", allowedOrigin).send({}),
      agent.post("/api/v1/auth/logout").set("Origin", allowedOrigin),
    ]);
    expect(attempts.map((response) => response.status)).toEqual([403, 403, 403]);
    expect(attempts.every((response) => response.body.error?.code === "CSRF_INVALID")).toBe(true);
  });

  it.each([
    ["mismatched origin", "https://attacker.example", undefined],
    ["null origin", "null", undefined],
    ["missing origin and referer", undefined, undefined],
    ["untrusted referer", undefined, "https://attacker.example/form"],
  ])("rejects %s", async (_description, origin, referer) => {
    const app = await loadApp();
    const { agent, token } = await csrfCredentials(app);
    let call = agent.post("/api/v1/auth/logout").set("X-CSRF-Token", token);
    if (origin) call = call.set("Origin", origin);
    if (referer) call = call.set("Referer", referer);
    const response = await call;
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CSRF_INVALID");
  });

  it("allows an allowlisted Referer when Origin is absent", async () => {
    const app = await loadApp();
    const { agent, token } = await csrfCredentials(app);
    const response = await agent.post("/api/v1/auth/logout")
      .set("Referer", `${allowedOrigin}/account`)
      .set("X-CSRF-Token", token);
    expect(response.status).toBe(200);
  });

  it("does not require CSRF for safe GET requests or CORS preflight", async () => {
    const app = await loadApp();
    const getResponse = await request(app).get("/api/v1/auth/csrf");
    const preflight = await request(app).options("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,x-csrf-token");
    expect(getResponse.status).toBe(200);
    expect(preflight.status).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe(allowedOrigin);
  });

  it("regenerates the login session and returns a fresh CSRF token", async () => {
    const app = await loadApp();
    const { agent, response: csrfResponse, token: initialToken } = await csrfCredentials(app);
    const originalCookie = csrfResponse.headers["set-cookie"]?.[0] ?? "";
    const login = await agent.post("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .set("X-CSRF-Token", initialToken)
      .send({ email: "ada@example.com", password: "correct passphrase" });

    expect(login.status).toBe(200);
    const regeneratedCookie = login.headers["set-cookie"]?.[0] ?? "";
    expect(regeneratedCookie).not.toBe("");
    expect(regeneratedCookie.split(";")[0]).not.toBe(originalCookie.split(";")[0]);
    const nextToken = login.body.data.csrfToken as string;
    expect(nextToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(nextToken).not.toBe(initialToken);
    expect([...mockState.sessions.values()].some((value) => value.userId === "user-1" && value.csrfToken === nextToken)).toBe(true);

    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
  });
});

describe("authentication rate limiting", () => {
  it("uses the configured trusted proxy hop so clients do not share one forwarded IP bucket", async () => {
    const app = await loadApp();
    expect(app.get("trust proxy")).toBe(1);

    const first = await csrfCredentials(app);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await first.agent.post("/api/v1/auth/login")
        .set("Origin", allowedOrigin)
        .set("X-Forwarded-For", "203.0.113.10")
        .set("X-CSRF-Token", first.token)
        .send({ email: "ada@example.com", password: "wrong passphrase" });
      expect(response.status).toBe(401);
    }

    const limited = await first.agent.post("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .set("X-Forwarded-For", "203.0.113.10")
      .set("X-CSRF-Token", first.token)
      .send({ email: "ada@example.com", password: "wrong passphrase" });
    expect(limited.status).toBe(429);
    expect(limited.headers["access-control-allow-origin"]).toBe(allowedOrigin);

    const second = await csrfCredentials(app);
    const independentClient = await second.agent.post("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .set("X-Forwarded-For", "203.0.113.11")
      .set("X-CSRF-Token", second.token)
      .send({ email: "ada@example.com", password: "wrong passphrase" });
    expect(independentClient.status).toBe(401);
  });

  it("keeps health and root paths outside authentication rate limits", async () => {
    const app = await loadApp();
    const credentials = await csrfCredentials(app);
    for (let attempt = 0; attempt < 11; attempt += 1) {
      await credentials.agent.post("/api/v1/auth/login")
        .set("Origin", allowedOrigin)
        .set("X-Forwarded-For", "203.0.113.12")
        .set("X-CSRF-Token", credentials.token)
        .send({ email: "ada@example.com", password: "wrong passphrase" });
    }

    expect((await request(app).get("/api/health/live")).status).toBe(200);
    expect((await request(app).get("/")).status).toBe(404);
  });

  it("enforces the configured IP limits and uses process-local storage", async () => {
    const app = await loadApp();
    const { agent, token } = await csrfCredentials(app);

    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await agent.post("/api/v1/auth/login")
        .set("Origin", allowedOrigin)
        .set("X-CSRF-Token", token)
        .send({ email: "ada@example.com", password: "wrong passphrase" });
      expect(response.status).toBe(401);
    }

    const limited = await agent.post("/api/v1/auth/login")
      .set("Origin", allowedOrigin)
      .set("X-CSRF-Token", token)
      .send({ email: "ada@example.com", password: "wrong passphrase" });
    expect(limited.status).toBe(429);
    expect(limited.body).toMatchObject({ status: "error", error: { code: "RATE_LIMITED" } });
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    expect(limited.headers["ratelimit-limit"]).toBe("10");
  });

  it("limits registration separately to five attempts per hour", async () => {
    const app = await loadApp();
    const { agent, token } = await csrfCredentials(app);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await agent.post("/api/v1/auth/register")
        .set("Origin", allowedOrigin)
        .set("X-CSRF-Token", token)
        .send({ name: "Grace", email: "grace@example.com", password: "long passphrase" });
      expect(response.status).toBe(201);
    }
    const limited = await agent.post("/api/v1/auth/register")
      .set("Origin", allowedOrigin)
      .set("X-CSRF-Token", token)
      .send({ name: "Grace", email: "grace@example.com", password: "long passphrase" });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("starts with clean limiter state for an independent test app", async () => {
    const firstApp = await loadApp();
    const first = await csrfCredentials(firstApp);
    const firstResponse = await first.agent.post("/api/v1/auth/login")
      .set("Origin", allowedOrigin).set("X-CSRF-Token", first.token)
      .send({ email: "ada@example.com", password: "wrong passphrase" });
    expect(firstResponse.status).toBe(401);

    const secondApp = await loadApp();
    const second = await csrfCredentials(secondApp);
    const secondResponse = await second.agent.post("/api/v1/auth/login")
      .set("Origin", allowedOrigin).set("X-CSRF-Token", second.token)
      .send({ email: "ada@example.com", password: "wrong passphrase" });
    expect(secondResponse.status).toBe(401);
  });
});
