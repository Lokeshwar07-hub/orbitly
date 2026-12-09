import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import { ReportsService } from "./reports.service.js";

export function createReportsController(prisma: PrismaClient) {
  const service = new ReportsService(prisma);
  const get: RequestHandler = async (_req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    const reports = await service.getForMembership(membership);
    res.status(200).json({ status: "success", data: { reports } });
  };
  return { get };
}
