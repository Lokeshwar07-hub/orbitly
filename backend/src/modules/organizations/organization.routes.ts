import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { requireAuth } from "../auth/auth.middleware.js";
import { requireOrganizationMembership } from "../../middleware/organization-membership.middleware.js";
import { createOrganizationController } from "./organization.controller.js";

export function createOrganizationRouter(prisma: PrismaClient) {
  const router = Router();
  const controller = createOrganizationController(prisma);

  router.post("/", requireAuth, controller.create);
  router.get("/", requireAuth, controller.list);
  router.get("/:organizationId", requireOrganizationMembership(prisma), controller.getById);
  router.get("/:organizationId/dashboard", requireAuth, requireOrganizationMembership(prisma), controller.dashboard);

  return router;
}
