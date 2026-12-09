import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/lib/prisma.js", () => ({
  prisma: { $queryRaw: vi.fn() },
}));

import { prisma } from "../../src/lib/prisma.js";
import { healthRouter } from "../../src/routes/health.routes.js";

const app = express().use("/api", healthRouter);

describe("health endpoints", () => {
  beforeEach(() => vi.mocked(prisma.$queryRaw).mockReset());

  it("serves liveness without querying the database", async () => {
    const response = await request(app).get("/api/health/live");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "healthy" });
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it("reports readiness when the database query succeeds", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([] as never);

    const response = await request(app).get("/api/health/ready");

    expect(response.status).toBe(200);
    expect(response.body.checks.database).toBe("connected");
  });

  it("returns a safe unavailable response when the database query fails", async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValueOnce(new Error("sensitive database detail"));

    const response = await request(app).get("/api/health/ready");

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ status: "unhealthy", checks: { database: "unavailable" } });
    expect(JSON.stringify(response.body)).not.toContain("sensitive database detail");
  });

  it("keeps the original health path as a readiness alias", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([] as never);

    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body.checks.database).toBe("connected");
  });
});
