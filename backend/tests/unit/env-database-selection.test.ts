import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loadEnv = () => import("../../src/config/env.ts");

const developmentDatabaseUrl = "postgresql://app:dummy@localhost:5432/orbitly";
const testDatabaseUrl = "postgresql://test:dummy@localhost:5432/orbitly_test";

describe("application database URL selection", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", undefined);
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("TEST_DATABASE_URL", undefined);
    vi.stubEnv("PORT", "4000");
    vi.stubEnv("CORS_ORIGINS", "http://localhost:5173");
    vi.stubEnv("SESSION_SECRET", "unit-test-session-secret-with-32-bytes-minimum");
    vi.stubEnv("TRUST_PROXY_HOPS", "0");
    vi.stubEnv("SESSION_COOKIE_SAME_SITE", undefined);
    vi.stubEnv("DOTENV_CONFIG_PATH", join(tmpdir(), "orbitly-env-selection-no-dotenv-file"));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses DATABASE_URL in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);

    const { env } = await loadEnv();

    expect(env.DATABASE_URL).toBe(developmentDatabaseUrl);
  });

  it("uses DATABASE_URL in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);
    vi.stubEnv("CORS_ORIGINS", "https://app.example.com");

    const { env } = await loadEnv();

    expect(env.DATABASE_URL).toBe(developmentDatabaseUrl);
  });

  it("uses TEST_DATABASE_URL in test mode", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);
    vi.stubEnv("TEST_DATABASE_URL", testDatabaseUrl);

    const { env } = await loadEnv();

    expect(env.DATABASE_URL).toBe(testDatabaseUrl);
  });

  it("uses TEST_DATABASE_URL without requiring DATABASE_URL", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", testDatabaseUrl);

    const { env } = await loadEnv();

    expect(env.DATABASE_URL).toBe(testDatabaseUrl);
  });

  it("rejects test mode when TEST_DATABASE_URL is missing", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);

    await expect(loadEnv()).rejects.toThrow("TEST_DATABASE_URL is required");
  });

  it("rejects a malformed TEST_DATABASE_URL", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "not-a-url");

    await expect(loadEnv()).rejects.toThrow("TEST_DATABASE_URL must be a valid PostgreSQL URL");
  });

  it("rejects the development database as TEST_DATABASE_URL", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", developmentDatabaseUrl);

    await expect(loadEnv()).rejects.toThrow("must target the database named orbitly_test");
  });

  it("rejects TEST_DATABASE_URL when it matches DATABASE_URL", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "postgres://test:dummy@localhost/orbitly_test");
    vi.stubEnv("DATABASE_URL", "postgresql://app:dummy@localhost:5432/orbitly_test?schema=public");

    await expect(loadEnv()).rejects.toThrow("must not target the same database as DATABASE_URL");
  });

  it("rejects an invalid NODE_ENV", async () => {
    vi.stubEnv("NODE_ENV", "staging");

    await expect(loadEnv()).rejects.toThrow("NODE_ENV must be development, test, or production");
  });

  it("rejects a missing NODE_ENV", async () => {
    await expect(loadEnv()).rejects.toThrow("NODE_ENV must be development, test, or production");
  });

  it("requires HTTPS CORS origins in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);
    vi.stubEnv("CORS_ORIGINS", "http://app.example.com");

    await expect(loadEnv()).rejects.toThrow("CORS_ORIGINS entries must use HTTPS in production");
  });

  it("rejects CORS entries that are not exact origins", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);
    vi.stubEnv("CORS_ORIGINS", "http://localhost:5173/path");

    await expect(loadEnv()).rejects.toThrow("exact HTTP(S) origins");
  });

  it("validates and exposes the trusted proxy hop count", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);
    vi.stubEnv("CORS_ORIGINS", "https://app.example.com");
    vi.stubEnv("TRUST_PROXY_HOPS", "1");

    const { env } = await loadEnv();

    expect(env.TRUST_PROXY_HOPS).toBe(1);
  });

  it("rejects invalid trusted proxy hop counts", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);
    vi.stubEnv("TRUST_PROXY_HOPS", "true");

    await expect(loadEnv()).rejects.toThrow("TRUST_PROXY_HOPS must be an integer");
  });

  it("allows SameSite=None only for secure production cookies", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", developmentDatabaseUrl);
    vi.stubEnv("SESSION_COOKIE_SAME_SITE", "none");

    await expect(loadEnv()).rejects.toThrow("SESSION_COOKIE_SAME_SITE=none is allowed only in production");
  });
});
