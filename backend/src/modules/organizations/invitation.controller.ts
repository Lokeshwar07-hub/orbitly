import { randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { env } from "../../config/env.js";
import { AppError } from "../../middleware/error.middleware.js";
import { createCsrfToken } from "../../middleware/csrf.middleware.js";
import { createInvitationSchema, acceptInvitationSchema, invitationPreviewSchema, invitationParamsSchema, organizationMembersParamsSchema } from "./invitation.schemas.js";
import { InvitationService } from "./invitation.service.js";

export function createInvitationController(prisma: PrismaClient) {
  const service = new InvitationService(prisma);
  const listMembers: RequestHandler = async (req, res) => {
    const parsed = organizationMembersParamsSchema.safeParse(req.params);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Organization ID is invalid.");
    const caller = res.locals.organizationMembership;
    if (!caller) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    const members = await service.listMembers(parsed.data.organizationId);
    res.status(200).json({ status: "success", data: { members } });
  };
  const listPending: RequestHandler = async (req, res) => {
    const parsed = organizationMembersParamsSchema.safeParse(req.params);
    const caller = res.locals.organizationMembership;
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Organization ID is invalid.");
    if (!caller || caller.role !== "ADMIN") throw new AppError(caller ? 403 : 404, caller ? "FORBIDDEN" : "ORGANIZATION_NOT_FOUND", caller ? "Only organization admins can manage invitations." : "Organization not found.");
    const invitations = await service.listPending(parsed.data.organizationId);
    res.status(200).json({ status: "success", data: { invitations } });
  };
  const create: RequestHandler = async (req, res) => {
    const parsed = createInvitationSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Invitation details are invalid.");
    const caller = res.locals.organizationMembership;
    if (!caller) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    const token = randomBytes(32).toString("base64url");
    const invitation = await service.create(caller.organizationId, caller.userId, parsed.data, token);
    const origin = req.get("origin");
    const safeOrigin = origin && env.CORS_ORIGINS.includes(origin) ? origin : env.CORS_ORIGINS[0];
    res.status(201).json({ status: "success", data: { invitation, ...(env.NODE_ENV === "development" && safeOrigin ? { acceptanceUrl: `${safeOrigin}/accept-invitation?token=${encodeURIComponent(token)}` } : {}) } });
  };
  const revoke: RequestHandler = async (req, res) => {
    const parsed = invitationParamsSchema.safeParse(req.params);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Organization or invitation ID is invalid.");
    const caller = res.locals.organizationMembership;
    if (!caller) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    const invitation = await service.revoke(parsed.data.organizationId, caller.userId, parsed.data.invitationId);
    res.status(200).json({ status: "success", data: { invitation } });
  };
  const accept: RequestHandler = async (req, res, next) => {
    const parsed = acceptInvitationSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Invitation details are invalid.");
    const hasRegistration = parsed.data.name !== undefined || parsed.data.password !== undefined;
    if (hasRegistration && (parsed.data.name === undefined || parsed.data.password === undefined)) throw new AppError(400, "VALIDATION_ERROR", "Name and password are both required to create an account.");
    const userId = req.session.userId;
    if (userId && hasRegistration) throw new AppError(400, "VALIDATION_ERROR", "Do not include registration details when signed in.");
    const result = await service.accept(parsed.data.token, userId, !userId && parsed.data.password && parsed.data.name ? { name: parsed.data.name, password: parsed.data.password } : undefined);
    if (!result.createdUser) {
      res.status(200).json({ status: "success", data: { membership: result.membership } });
      return;
    }
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = result.userId;
      req.session.csrfToken = createCsrfToken();
      const csrfToken = req.session.csrfToken;
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.status(201).json({ status: "success", data: { membership: result.membership, csrfToken } });
      });
    });
  };
  const preview: RequestHandler = async (req, res) => {
    const parsed = invitationPreviewSchema.safeParse({ token: req.query.token });
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Invitation token is invalid.");
    const invitation = await service.preview(parsed.data.token);
    res.status(200).json({ status: "success", data: { invitation } });
  };
  return { listMembers, listPending, create, revoke, accept, preview };
}
