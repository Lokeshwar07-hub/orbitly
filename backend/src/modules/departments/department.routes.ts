import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { requireAuth } from "../auth/auth.middleware.js";
import { requireOrganizationMembership } from "../../middleware/organization-membership.middleware.js";
import { createDepartmentController } from "./department.controller.js";

export function createDepartmentRouter(prisma: PrismaClient) {
  const router = Router();
  const controller = createDepartmentController(prisma);
  const membership = requireOrganizationMembership(prisma);
  router.get("/:organizationId/departments", requireAuth, membership, controller.list);
  router.post("/:organizationId/departments", requireAuth, membership, controller.create);
  router.get("/:organizationId/departments/:departmentId", requireAuth, membership, controller.get);
  router.patch("/:organizationId/departments/:departmentId", requireAuth, membership, controller.update);
  router.delete("/:organizationId/departments/:departmentId", requireAuth, membership, controller.remove);
  router.post("/:organizationId/departments/:departmentId/members/:membershipId", requireAuth, membership, controller.addMember);
  router.delete("/:organizationId/departments/:departmentId/members/:membershipId", requireAuth, membership, controller.removeMember);
  return router;
}
