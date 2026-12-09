import { Router } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { requireAuth } from "../auth/auth.middleware.js";
import { requireOrganizationMembership } from "../../middleware/organization-membership.middleware.js";
import { createInvitationController } from "./invitation.controller.js";
import { invitationAcceptanceRateLimiter, invitationPreviewRateLimiter } from "../../middleware/auth-rate-limit.middleware.js";

export function createOrganizationInvitationRouter(prisma: PrismaClient) {
  const router = Router();
  const controller = createInvitationController(prisma);
  const membership = requireOrganizationMembership(prisma);
  router.get("/:organizationId/members", requireAuth, membership, controller.listMembers);
  router.get("/:organizationId/invitations", requireAuth, membership, controller.listPending);
  router.post("/:organizationId/invitations", requireAuth, membership, controller.create);
  router.delete("/:organizationId/invitations/:invitationId", requireAuth, membership, controller.revoke);
  return router;
}

export function createInvitationAcceptanceRouter(prisma: PrismaClient) {
  const router = Router();
  const controller = createInvitationController(prisma);
  router.get("/preview", invitationPreviewRateLimiter, controller.preview);
  router.post("/accept", invitationAcceptanceRateLimiter, controller.accept);
  return router;
}
