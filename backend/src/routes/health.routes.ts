import { Router } from "express";
import { prisma } from "../lib/prisma.js";

export const healthRouter = Router();

healthRouter.get("/health/live", (_req, res) => {
  res.status(200).json({
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
});

const readinessHandler = async (_req: import("express").Request, res: import("express").Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      checks: { database: "connected" },
    });
  } catch {
    res.status(503).json({
      status: "unhealthy",
      timestamp: new Date().toISOString(),
      checks: { database: "unavailable" },
    });
  }
};

healthRouter.get("/health/ready", readinessHandler);
// Preserve the original endpoint for existing monitors.
healthRouter.get("/health", readinessHandler);
