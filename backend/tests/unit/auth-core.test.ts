import express from "express";
import session from "express-session";
import request from "supertest";
import argon2 from "argon2";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loginSchema, registerSchema } from "../../src/modules/auth/auth.schemas.js";

const testUrl = "postgresql://test:dummy@localhost:5432/orbitly_test";
vi.mock("../../src/lib/prisma.js", () => ({ prisma: { session: {}, user: {} } }));

let AuthService: typeof import("../../src/modules/auth/auth.service.js").AuthService;
let createAuthController: typeof import("../../src/modules/auth/auth.controller.js").createAuthController;
let createSessionMiddleware: typeof import("../../src/middleware/session.middleware.js").createSessionMiddleware;

beforeAll(async () => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("TEST_DATABASE_URL", testUrl);
  vi.stubEnv("SESSION_SECRET", "unit-test-session-secret-with-32-bytes-minimum");
  vi.stubEnv("CORS_ORIGINS", "http://localhost:5173");
  vi.stubEnv("DOTENV_CONFIG_PATH", "C:/orbitly-test-only/no-env-file");
  vi.resetModules();
  ({ AuthService } = await import("../../src/modules/auth/auth.service.js"));
  ({ createAuthController } = await import("../../src/modules/auth/auth.controller.js"));
  ({ createSessionMiddleware } = await import("../../src/middleware/session.middleware.js"));
});

afterAll(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

class TestStore extends session.Store {
  values = new Map<string, session.SessionData>();
  override get(sid: string, callback: (error: unknown, value?: session.SessionData | null) => void) {
    callback(null, this.values.get(sid) ?? null);
  }
  override set(sid: string, value: session.SessionData, callback?: (error?: unknown) => void) {
    this.values.set(sid, value);
    callback?.();
  }
  override destroy(sid: string, callback?: (error?: unknown) => void) {
    this.values.delete(sid);
    callback?.();
  }
  override touch(_sid: string, _value: session.SessionData, callback?: () => void) { callback?.(); }
}

function requestApp(prisma: object) {
  const app = express();
  const store = new TestStore();
  const controller = createAuthController(prisma as never);
  app.use(express.json());
  app.use(createSessionMiddleware(store));
  app.post("/register", controller.register);
  app.post("/login", controller.login);
  app.post("/logout", controller.logout);
  app.get("/me", controller.me);
  app.patch("/me", controller.updateMe);
  app.patch("/me/password", controller.changePassword);
  return { app, store };
}

describe("authentication schemas and service", () => {
  it("normalizes emails and accepts passphrases with spaces", () => {
    const parsed = registerSchema.parse({ name: " Ada ", email: " ADA@Example.COM ", password: "long passphrase" });
    expect(parsed).toMatchObject({ name: "Ada", email: "ada@example.com", password: "long passphrase" });
  });

  it("enforces password length boundaries without complexity rules", () => {
    expect(registerSchema.safeParse({ name: "A", email: "a@example.com", password: "1234567" }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "A", email: "a@example.com", password: "12345678" }).success).toBe(true);
    expect(registerSchema.safeParse({ name: "A", email: "a@example.com", password: "x".repeat(128) }).success).toBe(true);
    expect(registerSchema.safeParse({ name: "A", email: "a@example.com", password: "x".repeat(129) }).success).toBe(false);
  });

  it("hashes with Argon2id and returns safe registration fields", async () => {
    const db = { user: { create: vi.fn(async ({ select }: { select: Record<string, boolean> }) => ({
      id: "u1", name: "Ada", email: "ada@example.com", createdAt: new Date(),
      ...(select.passwordHash ? { passwordHash: "should-not-be-selected" } : {}),
    })) } };
    const service = new AuthService(db as never);
    const user = await service.register({ name: "Ada", email: "ada@example.com", password: "pass phrase" });
    const hash = db.user.create.mock.calls[0]![0].data.passwordHash;
    expect(await argon2.verify(hash, "pass phrase")).toBe(true);
    expect(db.user.create.mock.calls[0]![0].select).not.toHaveProperty("passwordHash");
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("maps Prisma duplicate email errors safely", async () => {
    const db = { user: { create: vi.fn().mockRejectedValue({ code: "P2002" }) } };
    await expect(new AuthService(db as never).register({ name: "Ada", email: "ada@example.com", password: "pass phrase" }))
      .rejects.toMatchObject({ statusCode: 409, code: "EMAIL_ALREADY_EXISTS" });
  });

  it("uses the same generic login error for missing and incorrect credentials", async () => {
    const missing = new AuthService({ user: { findUnique: vi.fn().mockResolvedValue(null) } } as never);
    await expect(missing.login({ email: "x@example.com", password: "password" })).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
  });

  it("updates only the profile name and never selects a password hash", async () => {
    const db = { user: { update: vi.fn().mockResolvedValue({ id: "u1", name: "Ada Lovelace", email: "ada@example.com", createdAt: new Date() }) } };
    const user = await new AuthService(db as never).updateProfile("u1", "Ada Lovelace");
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "u1" }, data: { name: "Ada Lovelace" }, select: expect.not.objectContaining({ passwordHash: true }) }));
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("verifies the current password and rotates the password while invalidating existing user sessions atomically", async () => {
    const hash = await argon2.hash("old passphrase", { type: argon2.argon2id });
    const tx = { user: { update: vi.fn().mockResolvedValue({}) }, session: { deleteMany: vi.fn().mockResolvedValue({ count: 2 }) } };
    const db = {
      user: { findUnique: vi.fn().mockResolvedValue({ id: "u1", passwordHash: hash }) },
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<void>) => callback(tx)),
    };
    const service = new AuthService(db as never);
    await expect(service.changePassword("u1", "wrong password", "new passphrase"))
      .rejects.toMatchObject({ code: "CURRENT_PASSWORD_INVALID" });
    expect(db.$transaction).not.toHaveBeenCalled();

    await service.changePassword("u1", "old passphrase", "new passphrase");
    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "u1" }, data: { passwordHash: expect.any(String) } }));
    expect(await argon2.verify(tx.user.update.mock.calls[0]![0].data.passwordHash, "new passphrase")).toBe(true);
    expect(tx.session.deleteMany).toHaveBeenCalledWith({ where: { data: { path: ["userId"], equals: "u1" } } });
  });
});

describe("authentication HTTP behavior", () => {
  it("regenerates and saves login sessions, returns safe /me data, and clears logout cookies", async () => {
    const hash = await argon2.hash("correct passphrase", { type: argon2.argon2id });
    const user = { id: "user-1", name: "Ada", email: "ada@example.com", passwordHash: hash, createdAt: new Date() };
    const db = {
      user: {
        create: vi.fn().mockResolvedValue({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt }),
        findUnique: vi.fn(async (args: { where: { email?: string; id?: string } }) => args.where.email ? user : ({ id: user.id, name: user.name, email: user.email, createdAt: user.createdAt, memberships: [] })),
      },
    };
    const { app } = requestApp(db);

    const register = await request(app).post("/register").send({ name: "Ada", email: " ADA@example.com ", password: "pass phrase" });
    expect(register.status).toBe(201);
    expect(register.body.data.user).not.toHaveProperty("passwordHash");

    const login = await request(app).post("/login").send({ email: "ADA@example.com", password: "correct passphrase" });
    expect(login.status).toBe(200);
    expect(login.headers["set-cookie"]?.[0]).toContain("HttpOnly");

    const me = await request(app).get("/me").set("Cookie", login.headers["set-cookie"]![0]);
    expect(me.status).toBe(200);
    expect(me.body.data.user).not.toHaveProperty("passwordHash");

    const logout = await request(app).post("/logout").set("Cookie", login.headers["set-cookie"]![0]);
    expect(logout.status).toBe(200);
    const clearedCookie = logout.headers["set-cookie"]?.[0] ?? "";
    expect(clearedCookie).toContain("orbitly.sid=");
    expect(clearedCookie).toContain("Path=/");
    expect(clearedCookie).toContain("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    expect(clearedCookie).toContain("HttpOnly");
    expect(clearedCookie).toContain("SameSite=Lax");
  });

  it("rejects unauthenticated /me", async () => {
    const { app } = requestApp({ user: { findUnique: vi.fn() } });
    const response = await request(app).get("/me");
    expect(response.status).toBe(401);
  });

  it("updates the authenticated profile and rotates the session after a password change", async () => {
    const oldHash = await argon2.hash("old passphrase", { type: argon2.argon2id });
    const safeUser = { id: "user-settings", name: "Ada", email: "ada@example.com", createdAt: new Date() };
    const deleteSessions = vi.fn().mockResolvedValue({ count: 1 });
    const tx = { user: { update: vi.fn().mockResolvedValue({}) }, session: { deleteMany: deleteSessions } };
    const db = {
      user: {
        findUnique: vi.fn(async (args: { where: { email?: string; id?: string }; select?: { passwordHash?: boolean } }) => (args.where.email || args.select?.passwordHash)
          ? { ...safeUser, passwordHash: oldHash }
          : args.where.id === safeUser.id ? { id: safeUser.id, name: safeUser.name, email: safeUser.email, createdAt: safeUser.createdAt, memberships: [] } : null),
        update: vi.fn(async ({ data }: { data: { name: string } }) => ({ ...safeUser, name: data.name })),
      },
      $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<void>) => callback(tx)),
    };
    const { app, store } = requestApp(db);
    deleteSessions.mockImplementation(async () => { store.values.clear(); return { count: 1 }; });
    const login = await request(app).post("/login").send({ email: safeUser.email, password: "old passphrase" });
    expect(login.status).toBe(200);
    const oldCookie = login.headers["set-cookie"]![0] as string;

    const profile = await request(app).patch("/me").set("Cookie", oldCookie).send({ name: "  Ada Lovelace  " });
    expect(profile.status).toBe(200);
    expect(profile.body.data.user).toMatchObject({ id: safeUser.id, name: "Ada Lovelace", email: safeUser.email });
    expect(profile.body.data.user).not.toHaveProperty("passwordHash");
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: safeUser.id }, data: { name: "Ada Lovelace" } }));

    const password = await request(app).patch("/me/password").set("Cookie", oldCookie).send({ currentPassword: "old passphrase", newPassword: "new passphrase" });
    expect(password.status).toBe(200);
    expect(password.body.data.csrfToken).toEqual(expect.any(String));
    expect(tx.session.deleteMany).toHaveBeenCalledWith({ where: { data: { path: ["userId"], equals: safeUser.id } } });
    const newCookie = password.headers["set-cookie"]![0] as string;
    const sessionId = (value: string) => decodeURIComponent(value.split(";", 1)[0]?.split("=", 2)[1] ?? "").replace(/^s:/, "").split(".", 1)[0];
    expect(sessionId(newCookie)).not.toBe(sessionId(oldCookie));
    expect(store.values.size).toBe(1);
    expect(store.values.has(sessionId(oldCookie))).toBe(false);
    expect(store.values.has(sessionId(newCookie))).toBe(true);
    expect((await request(app).get("/me").set("Cookie", oldCookie)).status).toBe(401);
    expect((await request(app).get("/me").set("Cookie", newCookie)).status).toBe(200);
  });
});
