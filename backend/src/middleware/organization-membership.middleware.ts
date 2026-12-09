import type { RequestHandler } from "express";
import type { PrismaClient } from "../generated/prisma/client.js";
import { AppError } from "./error.middleware.js";
import { OrganizationService } from "../modules/organizations/organization.service.js";
import { organizationIdParamsSchema } from "../modules/organizations/organization.schemas.js";

export function requireOrganizationMembership(prisma: PrismaClient): RequestHandler {
  const service = new OrganizationService(prisma);

  return async (req, res, next) => {
    const userId = req.session.userId;
    if (!userId) {
      throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
    }

    const parsedParams = organizationIdParamsSchema.safeParse(req.params);
    if (!parsedParams.success) {
      throw new AppError(400, "VALIDATION_ERROR", "Organization ID is invalid.");
    }

    const membership = await service.findMembership(userId, parsedParams.data.organizationId);
    if (!membership) {
      throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    }

    res.locals.organizationMembership = membership;
    next();
  };
}
