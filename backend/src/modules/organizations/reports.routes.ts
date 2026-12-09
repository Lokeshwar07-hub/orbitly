import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { requireAuth } from "../auth/auth.middleware.js";
import { requireOrganizationMembership } from "../../middleware/organization-membership.middleware.js";
import { createReportsController } from "./reports.controller.js";

export function createReportsRouter(prisma: PrismaClient) {
  const router = Router();
  const controller = createReportsController(prisma);
  router.get("/:organizationId/reports", requireAuth, requireOrganizationMembership(prisma), controller.get);
  return router;
}
