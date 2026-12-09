import express from "express";
import session from "express-session";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const allowedOrigin = "https://ui.orbitly.test";
const safeTestUrl = "postgresql://test:dummy@localhost:5432/orbitly_test";
const dotenvPath = "C:/orbitly-test-only/no-env-file";

vi.mock("../../src/lib/prisma.js", () => ({
  prisma: {
    session: {},
    $queryRaw: vi.fn(),
  },
}));

class FakeSessionStore extends session.Store {
  setCalls = 0;

  override get(_sid: string, callback: (error: unknown, value?: session.SessionData | null) => void) {
    callback(null, null);
  }

  override set(_sid: string, _data: session.SessionData, callback?: (error?: unknown) => void) {
    this.setCalls += 1;
    callback?.();
  }

  override destroy(_sid: string, callback?: (error?: unknown) => void) {
    callback?.();
  }

  override touch(_sid: string, _data: session.SessionData, callback?: () => void) {
    callback?.();
  }
}

let appModule: typeof import("../../src/app.js");
let middlewareModule: typeof import("../../src/middleware/session.middleware.js");

beforeAll(async () => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("TEST_DATABASE_URL", safeTestUrl);
  vi.stubEnv("SESSION_SECRET", "unit-test-session-secret-with-32-bytes-minimum");
  vi.stubEnv("CORS_ORIGINS", allowedOrigin);
  vi.stubEnv("DOTENV_CONFIG_PATH", dotenvPath);
  vi.resetModules();

  [appModule, middlewareModule] = await Promise.all([
    import("../../src/app.js"),
    import("../../src/middleware/session.middleware.js"),
  ]);
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

function makeSessionTestApp(store: FakeSessionStore) {
  const testApp = express();
  testApp.use(middlewareModule.createSessionMiddleware(store));
  testApp.get("/empty", (_req, res) => res.status(200).end());
  testApp.get("/establish", (req, res) => {
    (req.session as typeof req.session & { userId: string }).userId = "test-user";
    res.status(200).end();
  });
  return testApp;
}

describe("session middleware integration", () => {
  it("does not save or set a cookie for an uninitialized session", async () => {
    const store = new FakeSessionStore();
    const response = await request(makeSessionTestApp(store)).get("/empty");

    expect(response.status).toBe(200);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(store.setCalls).toBe(0);
  });

  it("sets the approved cookie attributes when the session is established", async () => {
    const store = new FakeSessionStore();
    const requestStartedAt = Date.now();
    const response = await request(makeSessionTestApp(store)).get("/establish");
    const cookie = response.headers["set-cookie"]?.[0] ?? "";
    const expiresAt = Date.parse(cookie.match(/Expires=([^;]+)/)?.[1] ?? "");

    expect(response.status).toBe(200);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(expiresAt).toBeGreaterThanOrEqual(requestStartedAt + 24 * 60 * 60 * 1000 - 1_000);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 24 * 60 * 60 * 1000 + 1_000);
    expect(cookie).not.toContain("Secure");
    expect(store.setCalls).toBe(1);
  });

  it("grants credentialed CORS only to an allowlisted origin", async () => {
    const response = await request(appModule.app)
      .get("/api/not-a-real-route")
      .set("Origin", allowedOrigin);

    expect(response.headers["access-control-allow-origin"]).toBe(allowedOrigin);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("does not grant CORS access to a disallowed origin", async () => {
    const response = await request(appModule.app)
      .get("/api/not-a-real-route")
      .set("Origin", "https://untrusted.example");

    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    expect(response.headers["access-control-allow-credentials"]).toBeUndefined();
  });
});
