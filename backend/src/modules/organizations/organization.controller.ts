import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import { OrganizationService } from "./organization.service.js";
import { createOrganizationSchema } from "./organization.schemas.js";
import { DashboardService } from "./dashboard.service.js";
import { dashboardQuerySchema } from "./dashboard.schemas.js";

export function createOrganizationController(prisma: PrismaClient) {
  const service = new OrganizationService(prisma);
  const dashboardService = new DashboardService(prisma);

  const list: RequestHandler = async (req, res) => {
    const userId = req.session.userId;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");

    const organizations = await service.listForUser(userId);
    res.status(200).json({ status: "success", data: { organizations } });
  };

  const create: RequestHandler = async (req, res) => {
    const userId = req.session.userId;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
    const parsed = createOrganizationSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Organization name must be 2–80 characters.");
    const organization = await service.createForUser(userId, parsed.data.name);
    res.status(201).json({ status: "success", data: { organization } });
  };

  const getById: RequestHandler = (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const organization = service.organizationForMembership(membership);
    res.status(200).json({ status: "success", data: { organization } });
  };

  const dashboard: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    const parsed = dashboardQuerySchema.safeParse(req.query);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Dashboard date range is invalid.");
    const dashboard = await dashboardService.getForMembership(membership, parsed.data);
    res.status(200).json({ status: "success", data: { dashboard } });
  };

  return { list, create, getById, dashboard };
}
