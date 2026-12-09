import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { requireAuth } from "../auth/auth.middleware.js";
import { requireOrganizationMembership } from "../../middleware/organization-membership.middleware.js";
import { createTaskController } from "./task.controller.js";

export function createTaskRouter(prisma: PrismaClient) {
  const router = Router();
  const controller = createTaskController(prisma);
  const requireOrganization = requireOrganizationMembership(prisma);

  router.post(
    "/:organizationId/projects/:projectId/tasks",
    requireAuth,
    requireOrganization,
    controller.createForProject,
  );
  router.get(
    "/:organizationId/projects/:projectId/tasks",
    requireAuth,
    requireOrganization,
    controller.listForProject,
  );
  router.get(
    "/:organizationId/projects/:projectId/tasks/:taskId",
    requireAuth,
    requireOrganization,
    controller.getForProject,
  );
  router.patch(
    "/:organizationId/projects/:projectId/tasks/:taskId",
    requireAuth,
    requireOrganization,
    controller.updateForProject,
  );
  router.patch(
    "/:organizationId/projects/:projectId/tasks/:taskId/status",
    requireAuth,
    requireOrganization,
    controller.updateStatus,
  );
  router.post(
    "/:organizationId/projects/:projectId/tasks/:taskId/assignments",
    requireAuth,
    requireOrganization,
    controller.assignProjectMember,
  );
  router.delete(
    "/:organizationId/projects/:projectId/tasks/:taskId/assignments/:projectMemberId",
    requireAuth,
    requireOrganization,
    controller.removeProjectMemberAssignment,
  );

  return router;
}

export function createMyTasksRouter(prisma: PrismaClient) {
  const router = Router();
  const controller = createTaskController(prisma);
  router.get("/mine", requireAuth, controller.listMine);
  return router;
}
