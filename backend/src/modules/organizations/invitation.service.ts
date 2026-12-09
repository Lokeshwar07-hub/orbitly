import { createHash } from "node:crypto";
import argon2 from "argon2";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import type { CreateInvitationInput } from "./invitation.schemas.js";

const invitationFields = { id: true, email: true, role: true, expiresAt: true, createdAt: true } as const;
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const prismaCode = (error: unknown, code: string) => typeof error === "object" && error !== null && "code" in error && error.code === code;

export class InvitationService {
  constructor(private readonly prisma: PrismaClient) {}

  async listMembers(organizationId: string) {
    return this.prisma.membership.findMany({
      where: { organizationId },
      select: { id: true, role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
      orderBy: [{ role: "asc" }, { user: { name: "asc" } }],
    });
  }

  async listPending(organizationId: string) {
    await this.prisma.invitation.updateMany({ where: { organizationId, status: "PENDING", expiresAt: { lte: new Date() } }, data: { status: "EXPIRED" } });
    return this.prisma.invitation.findMany({
      where: { organizationId, status: "PENDING", expiresAt: { gt: new Date() } },
      select: invitationFields,
      orderBy: { createdAt: "desc" },
    });
  }

  async create(organizationId: string, userId: string, input: CreateInvitationInput, token: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const actor = await tx.membership.findUnique({
          where: { userId_organizationId: { userId, organizationId } },
          select: { id: true, role: true },
        });
        if (!actor) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
        if (actor.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Only organization admins can invite members.");
        const existingUser = await tx.user.findFirst({ where: { email: { equals: input.email, mode: "insensitive" } }, select: { id: true } });
        if (existingUser) {
          const member = await tx.membership.findUnique({ where: { userId_organizationId: { userId: existingUser.id, organizationId } }, select: { id: true } });
          if (member) throw new AppError(409, "ALREADY_ORGANIZATION_MEMBER", "This person is already an organization member.");
        }
        const active = await tx.invitation.findFirst({ where: { organizationId, email: input.email, status: "PENDING", expiresAt: { gt: new Date() } }, select: { id: true } });
        if (active) throw new AppError(409, "INVITATION_ALREADY_EXISTS", "An active invitation already exists for this email.");
        const invitation = await tx.invitation.create({
          data: { email: input.email, role: input.role, organizationId, invitedByMembershipId: actor.id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
          select: invitationFields,
        });
        await tx.activity.create({ data: { action: "INVITATION_CREATED", details: { role: input.role }, organizationId, actorUserId: userId, actorMembershipId: actor.id }, select: { id: true } });
        return invitation;
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (prismaCode(error, "P2002")) throw new AppError(409, "INVITATION_ALREADY_EXISTS", "An active invitation already exists for this email.");
      if (prismaCode(error, "P2034")) throw new AppError(409, "INVITATION_CONFLICT", "Invitation data changed. Please retry.");
      throw error;
    }
  }

  async revoke(organizationId: string, userId: string, invitationId: string) {
    const actor = await this.prisma.membership.findUnique({ where: { userId_organizationId: { userId, organizationId } }, select: { id: true, role: true } });
    if (!actor) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    if (actor.role !== "ADMIN") throw new AppError(403, "FORBIDDEN", "Only organization admins can revoke invitations.");
    return this.prisma.$transaction(async (tx) => {
      const result = await tx.invitation.updateMany({ where: { id: invitationId, organizationId, status: "PENDING" }, data: { status: "REVOKED" } });
      if (result.count !== 1) throw new AppError(404, "INVITATION_NOT_FOUND", "Invitation not found.");
      await tx.activity.create({ data: { action: "INVITATION_REVOKED", details: {}, organizationId, actorUserId: userId, actorMembershipId: actor.id }, select: { id: true } });
      return { id: invitationId, status: "REVOKED" as const };
    });
  }

  async accept(token: string, userId?: string, newUser?: { name: string; password: string }) {
    const hash = tokenHash(token);
    const invite = await this.prisma.invitation.findUnique({ where: { tokenHash: hash }, select: { id: true, email: true, status: true, expiresAt: true } });
    if (!invite) throw new AppError(404, "INVITATION_INVALID", "This invitation link is invalid.");
    if (invite.status === "REVOKED") throw new AppError(410, "INVITATION_REVOKED", "This invitation has been revoked.");
    if (invite.status === "ACCEPTED") throw new AppError(409, "INVITATION_ALREADY_ACCEPTED", "This invitation has already been accepted.");
    if (invite.status !== "PENDING") throw new AppError(410, "INVITATION_EXPIRED", "This invitation has expired.");
    if (invite.expiresAt <= new Date()) {
      await this.prisma.invitation.updateMany({ where: { id: invite.id, status: "PENDING" }, data: { status: "EXPIRED" } });
      throw new AppError(410, "INVITATION_EXPIRED", "This invitation has expired.");
    }

    if (!userId && !newUser) throw new AppError(400, "VALIDATION_ERROR", "Name and password are required to create an account.");
    if (userId && newUser) throw new AppError(400, "VALIDATION_ERROR", "Sign in before accepting this invitation.");
    if (!userId && newUser) {
      const existing = await this.prisma.user.findFirst({ where: { email: { equals: invite.email, mode: "insensitive" } }, select: { id: true } });
      if (existing) throw new AppError(401, "INVITATION_LOGIN_REQUIRED", "An account already exists for this invitation. Sign in to accept it.");
    }
    const passwordHash = newUser ? await argon2.hash(newUser.password, { type: argon2.argon2id }) : undefined;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.invitation.findUnique({ where: { id: invite.id }, select: { id: true, email: true, role: true, status: true, expiresAt: true, organizationId: true } });
        if (!current || current.status !== "PENDING") throw new AppError(404, "INVITATION_NOT_FOUND", "Invitation is invalid or no longer available.");
        if (current.expiresAt <= new Date()) throw new AppError(410, "INVITATION_EXPIRED", "This invitation has expired.");

        let targetUserId = userId;
        if (userId) {
          const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
          if (!user) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
          if (user.email.toLowerCase() !== current.email.toLowerCase()) throw new AppError(403, "INVITATION_EMAIL_MISMATCH", "Sign in with the email address this invitation was sent to.");
          targetUserId = user.id;
        } else {
          const existing = await tx.user.findFirst({ where: { email: { equals: current.email, mode: "insensitive" } }, select: { id: true } });
          if (existing) throw new AppError(401, "INVITATION_LOGIN_REQUIRED", "An account already exists for this invitation. Sign in to accept it.");
          const created = await tx.user.create({ data: { name: newUser!.name, email: current.email, passwordHash: passwordHash! }, select: { id: true } });
          targetUserId = created.id;
        }

        const existingMembership = await tx.membership.findUnique({ where: { userId_organizationId: { userId: targetUserId!, organizationId: current.organizationId } }, select: { id: true } });
        if (existingMembership) throw new AppError(409, "ALREADY_ORGANIZATION_MEMBER", "You already belong to this organization.");
        const consumed = await tx.invitation.updateMany({ where: { id: current.id, status: "PENDING", expiresAt: { gt: new Date() } }, data: { status: "ACCEPTED", acceptedAt: new Date() } });
        if (consumed.count !== 1) throw new AppError(409, "INVITATION_CONFLICT", "This invitation was already used or is no longer available.");
        const membership = await tx.membership.create({ data: { userId: targetUserId!, organizationId: current.organizationId, role: current.role }, select: { id: true, organizationId: true, role: true, organization: { select: { id: true, name: true } } } });
        await tx.activity.create({ data: { action: "INVITATION_ACCEPTED", details: { role: current.role }, organizationId: current.organizationId, actorUserId: targetUserId!, actorMembershipId: membership.id }, select: { id: true } });
        return { membership, createdUser: !userId, userId: targetUserId! };
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (prismaCode(error, "P2002")) throw new AppError(409, "INVITATION_CONFLICT", "This invitation was already used or the membership already exists.");
      if (prismaCode(error, "P2034")) throw new AppError(409, "INVITATION_CONFLICT", "This invitation was already used or changed. Please retry.");
      throw error;
    }
  }

  async preview(token: string) {
    const invite = await this.prisma.invitation.findUnique({
      where: { tokenHash: tokenHash(token) },
      select: { email: true, role: true, status: true, expiresAt: true, organization: { select: { name: true } } },
    });
    if (!invite) throw new AppError(404, "INVITATION_INVALID", "This invitation link is invalid.");
    if (invite.status === "REVOKED") throw new AppError(410, "INVITATION_REVOKED", "This invitation has been revoked.");
    if (invite.status === "ACCEPTED") throw new AppError(409, "INVITATION_ALREADY_ACCEPTED", "This invitation has already been accepted.");
    if (invite.status === "EXPIRED" || invite.expiresAt <= new Date()) {
      if (invite.status === "PENDING") await this.prisma.invitation.updateMany({ where: { tokenHash: tokenHash(token), status: "PENDING" }, data: { status: "EXPIRED" } });
      throw new AppError(410, "INVITATION_EXPIRED", "This invitation has expired.");
    }
    return { email: invite.email, role: invite.role, organizationName: invite.organization.name, expiresAt: invite.expiresAt };
  }
}
