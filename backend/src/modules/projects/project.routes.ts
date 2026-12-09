import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { requireAuth } from "../auth/auth.middleware.js";
import { requireOrganizationMembership } from "../../middleware/organization-membership.middleware.js";
import { createProjectController } from "./project.controller.js";

export function createProjectRouter(prisma: PrismaClient) {
  const router = Router();
  const controller = createProjectController(prisma);
  const requireOrganization = requireOrganizationMembership(prisma);

  router.post("/:organizationId/projects", requireAuth, requireOrganization, controller.create);
  router.get("/:organizationId/projects", requireAuth, requireOrganization, controller.list);
  router.get("/:organizationId/projects/:projectId", requireAuth, requireOrganization, controller.getById);
  router.patch("/:organizationId/projects/:projectId", requireAuth, requireOrganization, controller.update);
  router.post("/:organizationId/projects/:projectId/archive", requireAuth, requireOrganization, controller.archive);
  router.post("/:organizationId/projects/:projectId/restore", requireAuth, requireOrganization, controller.restore);
  router.get("/:organizationId/projects/:projectId/members", requireAuth, requireOrganization, controller.listMembers);
  router.post("/:organizationId/projects/:projectId/members", requireAuth, requireOrganization, controller.addMember);
  router.delete("/:organizationId/projects/:projectId/members/:membershipId", requireAuth, requireOrganization, controller.removeMember);

  return router;
}
