import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loadTestEnv = () => import("../../src/config/test-env.ts");

describe("test database environment guard", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", undefined);
    vi.stubEnv("TEST_DATABASE_URL", undefined);
    vi.stubEnv("DATABASE_URL", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("rejects a missing NODE_ENV", async () => {
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://test:dummy@localhost:5432/orbitly_test");

    await expect(loadTestEnv()).rejects.toThrow('NODE_ENV="test"');
  });

  it("rejects NODE_ENV when it is not test", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://test:dummy@localhost:5432/orbitly_test");

    await expect(loadTestEnv()).rejects.toThrow('NODE_ENV="test"');
  });

  it("rejects a missing TEST_DATABASE_URL even when DATABASE_URL exists", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_URL", "postgresql://app:dummy@localhost:5432/orbitly");

    await expect(loadTestEnv()).rejects.toThrow("TEST_DATABASE_URL is required");
  });

  it("rejects a malformed TEST_DATABASE_URL", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "not-a-url");

    await expect(loadTestEnv()).rejects.toThrow("TEST_DATABASE_URL must be a valid PostgreSQL URL");
  });

  it("rejects a non-PostgreSQL URL scheme", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "https://test:dummy@localhost/orbitly_test");

    await expect(loadTestEnv()).rejects.toThrow("must use the postgres:// or postgresql:// scheme");
  });

  it("rejects a URL with no database name", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://test:dummy@localhost:5432");

    await expect(loadTestEnv()).rejects.toThrow("must include a database name");
  });

  it("rejects the development database name", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://test:dummy@localhost:5432/orbitly");

    await expect(loadTestEnv()).rejects.toThrow("must target the database named orbitly_test");
  });

  it("accepts the orbitly_test database name", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://test:dummy@localhost:5432/orbitly_test?schema=public");

    const { testEnv } = await loadTestEnv();

    expect(testEnv.NODE_ENV).toBe("test");
    expect(testEnv.TEST_DATABASE_URL).toBe(
      "postgresql://test:dummy@localhost:5432/orbitly_test?schema=public",
    );
  });

  it("rejects TEST_DATABASE_URL when it targets the same database as DATABASE_URL", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://test:dummy@localhost:5432/orbitly_test");
    vi.stubEnv("DATABASE_URL", "postgresql://app:dummy@localhost:5432/orbitly_test");

    await expect(loadTestEnv()).rejects.toThrow("must not target the same database as DATABASE_URL");
  });

  it("rejects the same database across PostgreSQL schemes and default-port notation", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "postgres://test:dummy@LOCALHOST/orbitly_test");
    vi.stubEnv("DATABASE_URL", "postgresql://app:dummy@localhost:5432/orbitly_test?schema=public");

    await expect(loadTestEnv()).rejects.toThrow("must not target the same database as DATABASE_URL");
  });

  it("accepts different test and application databases", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://test:dummy@localhost:5432/orbitly_test");
    vi.stubEnv("DATABASE_URL", "postgresql://app:dummy@localhost:5432/orbitly");

    const { testEnv } = await loadTestEnv();

    expect(testEnv.TEST_DATABASE_URL).toContain("/orbitly_test");
  });

  it("rejects a malformed DATABASE_URL when it is present", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("TEST_DATABASE_URL", "postgresql://test:dummy@localhost:5432/orbitly_test");
    vi.stubEnv("DATABASE_URL", "not-a-url");

    await expect(loadTestEnv()).rejects.toThrow("DATABASE_URL must be a valid PostgreSQL URL");
  });
});
