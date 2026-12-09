import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const dbUrl = "postgresql://test:dummy@localhost:5432/orbitly_test";
const organizationId = "11111111-1111-4111-8111-111111111111";
const token = "A".repeat(43);
const expiration = new Date(Date.now() + 60_000);

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("TEST_DATABASE_URL", dbUrl);
  vi.stubEnv("SESSION_SECRET", "unit-test-session-secret-with-32-bytes-minimum");
  vi.stubEnv("CORS_ORIGINS", "https://ui.orbitly.test");
  vi.resetModules();
});
afterAll(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function loadService(prisma: object) {
  const { InvitationService } = await import("../../src/modules/organizations/invitation.service.js");
  return new InvitationService(prisma as never);
}

describe("organization invitations", () => {
  it("allows an ADMIN to create a normalized non-admin invitation with a hashed token", async () => {
    const inviteCreate = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "invite-id", email: data.email, role: data.role, expiresAt: data.expiresAt, createdAt: new Date() }));
    const transaction = {
      activity: { create: vi.fn(async () => ({ id: "activity-id" })) },
      membership: { findUnique: vi.fn(async () => ({ id: "admin-member", role: "ADMIN" })) },
      user: { findFirst: vi.fn(async () => null) },
      invitation: { findFirst: vi.fn(async () => null), create: inviteCreate },
    };
    const prisma = { $transaction: vi.fn(async (callback: (tx: object) => unknown) => callback(transaction)) };
    const service = await loadService(prisma);
    await service.create(organizationId, "admin-user", { email: "invitee@example.test", role: "TEAM_LEAD" }, token);
    expect(transaction.membership.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { userId_organizationId: { userId: "admin-user", organizationId } } }));
    const saved = inviteCreate.mock.calls[0][0].data;
    expect(saved).toMatchObject({ email: "invitee@example.test", role: "TEAM_LEAD", organizationId, invitedByMembershipId: "admin-member" });
    expect(saved.tokenHash).not.toBe(token);
    expect(String(saved.tokenHash)).toHaveLength(64);
    expect(saved.expiresAt).toBeInstanceOf(Date);
    expect(transaction.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      action: "INVITATION_CREATED",
      organizationId,
      actorUserId: "admin-user",
      actorMembershipId: "admin-member",
      details: { role: "TEAM_LEAD" },
    }), select: { id: true } });
    expect(JSON.stringify(transaction.activity.create.mock.calls[0]?.[0])).not.toContain(token);
  });

  it("rejects non-admin invitation creation and client-selected ADMIN role", async () => {
    const transaction = { membership: { findUnique: vi.fn(async () => ({ id: "lead-member", role: "TEAM_LEAD" })) } };
    const prisma = { $transaction: vi.fn(async (callback: (tx: object) => unknown) => callback(transaction)) };
    const service = await loadService(prisma);
    await expect(service.create(organizationId, "lead-user", { email: "new@example.test", role: "EMPLOYEE" }, token)).rejects.toMatchObject({ statusCode: 403, code: "FORBIDDEN" });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    const { createInvitationSchema } = await import("../../src/modules/organizations/invitation.schemas.js");
    expect(createInvitationSchema.safeParse({ email: "new@example.test", role: "ADMIN" }).success).toBe(false);
  });

  it("rejects duplicate memberships and active invitations", async () => {
    const tx = {
      membership: { findUnique: vi.fn(async () => ({ id: "admin", role: "ADMIN" })) },
      user: { findFirst: vi.fn(async () => ({ id: "already-user" })) },
      invitation: { findFirst: vi.fn(async () => null) },
    };
    const prisma = { $transaction: vi.fn(async (callback: (tx: object) => unknown) => callback({ ...tx, membership: { ...tx.membership, findUnique: vi.fn().mockResolvedValueOnce({ id: "admin", role: "ADMIN" }).mockResolvedValueOnce({ id: "existing-membership" }) } })) };
    const service = await loadService(prisma);
    await expect(service.create(organizationId, "admin-user", { email: "existing@example.test", role: "EMPLOYEE" }, token)).rejects.toMatchObject({ statusCode: 409, code: "ALREADY_ORGANIZATION_MEMBER" });
  });

  it("records revocation with the authenticated admin and organization, without invitation secrets", async () => {
    const activityCreate = vi.fn(async () => ({ id: "activity-id" }));
    const invitationUpdate = vi.fn(async () => ({ count: 1 }));
    const tx = { activity: { create: activityCreate }, invitation: { updateMany: invitationUpdate } };
    const prisma = {
      membership: { findUnique: vi.fn(async () => ({ id: "admin-member", role: "ADMIN" })) },
      $transaction: vi.fn(async (callback: (transaction: object) => unknown) => callback(tx)),
    };
    const service = await loadService(prisma);
    await expect(service.revoke(organizationId, "admin-user", "invitation-id")).resolves.toEqual({ id: "invitation-id", status: "REVOKED" });
    expect(invitationUpdate).toHaveBeenCalledWith({ where: { id: "invitation-id", organizationId, status: "PENDING" }, data: { status: "REVOKED" } });
    expect(activityCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "INVITATION_REVOKED", organizationId, actorUserId: "admin-user", actorMembershipId: "admin-member", details: {} }), select: { id: true } });
    expect(JSON.stringify(activityCreate.mock.calls[0]?.[0])).not.toContain(token);
  });

  it("atomically accepts a valid invitation for a matching signed-in user", async () => {
    const invite = { id: "invite-id", email: "person@example.test", role: "EMPLOYEE", status: "PENDING", expiresAt: expiration, organizationId };
    const tx = {
      activity: { create: vi.fn(async () => ({ id: "activity-id" })) },
      invitation: { findUnique: vi.fn(async () => invite), updateMany: vi.fn(async () => ({ count: 1 })) },
      user: { findUnique: vi.fn(async () => ({ id: "person-id", email: "person@example.test" })) },
      membership: { findUnique: vi.fn(async () => null), create: vi.fn(async () => ({ id: "member-id", organizationId, role: "EMPLOYEE", organization: { id: organizationId, name: "Acme" } })) },
    };
    const prisma = { invitation: { findUnique: vi.fn(async () => invite) }, $transaction: vi.fn(async (callback: (transaction: object) => unknown) => callback(tx)) };
    const service = await loadService(prisma);
    const result = await service.accept(token, "person-id");
    expect(result).toMatchObject({ createdUser: false, userId: "person-id", membership: { id: "member-id", role: "EMPLOYEE" } });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(tx.invitation.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "invite-id", status: "PENDING", expiresAt: { gt: expect.any(Date) } }, data: { status: "ACCEPTED", acceptedAt: expect.any(Date) } }));
    expect(tx.membership.create).toHaveBeenCalledWith(expect.objectContaining({ data: { userId: "person-id", organizationId, role: "EMPLOYEE" } }));
    expect(tx.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "INVITATION_ACCEPTED", organizationId, actorUserId: "person-id", actorMembershipId: "member-id", details: { role: "EMPLOYEE" } }), select: { id: true } });
  });

  it("rejects email mismatch and expired/revoked invitation tokens", async () => {
    const invite = { id: "invite-id", email: "expected@example.test", role: "EMPLOYEE", status: "PENDING", expiresAt: expiration, organizationId };
    const tx = {
      invitation: { findUnique: vi.fn(async () => invite) },
      user: { findUnique: vi.fn(async () => ({ id: "user-id", email: "other@example.test" })) },
    };
    const service = await loadService({ invitation: { findUnique: vi.fn(async () => invite) }, $transaction: vi.fn(async (cb: (tx: object) => unknown) => cb(tx)) });
    await expect(service.accept(token, "user-id")).rejects.toMatchObject({ statusCode: 403, code: "INVITATION_EMAIL_MISMATCH" });
    const expired = { ...invite, expiresAt: new Date(Date.now() - 1000) };
    const expiredService = await loadService({ invitation: { findUnique: vi.fn(async () => expired), updateMany: vi.fn(async () => ({ count: 1 })) } });
    await expect(expiredService.accept(token, "user-id")).rejects.toMatchObject({ statusCode: 410, code: "INVITATION_EXPIRED" });
    const revokedService = await loadService({ invitation: { findUnique: vi.fn(async () => ({ ...invite, status: "REVOKED" })) } });
    await expect(revokedService.accept(token, "user-id")).rejects.toMatchObject({ statusCode: 410, code: "INVITATION_REVOKED" });
  });

  it("creates the new user, membership, and accepted state in one transaction", async () => {
    const invite = { id: "invite-id", email: "new@example.test", role: "TEAM_LEAD", status: "PENDING", expiresAt: expiration, organizationId };
    const tx = {
      activity: { create: vi.fn(async () => ({ id: "activity-id" })) },
      invitation: { findUnique: vi.fn(async () => invite), updateMany: vi.fn(async () => ({ count: 1 })) },
      user: { findFirst: vi.fn(async () => null), create: vi.fn(async () => ({ id: "created-user" })) },
      membership: { findUnique: vi.fn(async () => null), create: vi.fn(async () => ({ id: "new-member", organizationId, role: "TEAM_LEAD", organization: { id: organizationId, name: "Acme" } })) },
    };
    const prisma = { invitation: { findUnique: vi.fn(async () => invite) }, user: { findFirst: vi.fn(async () => null) }, $transaction: vi.fn(async (cb: (tx: object) => unknown) => cb(tx)) };
    const service = await loadService(prisma);
    const result = await service.accept(token, undefined, { name: "New Person", password: "correct horse battery" });
    expect(result).toMatchObject({ createdUser: true, userId: "created-user", membership: { role: "TEAM_LEAD" } });
    expect(tx.user.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ name: "New Person", email: "new@example.test", passwordHash: expect.any(String) }), select: { id: true } }));
    expect(tx.membership.create).toHaveBeenCalledOnce();
    expect(tx.invitation.updateMany).toHaveBeenCalledOnce();
    expect(tx.activity.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "INVITATION_ACCEPTED", organizationId, actorUserId: "created-user", actorMembershipId: "new-member", details: { role: "TEAM_LEAD" } }), select: { id: true } });
    expect(JSON.stringify(tx.activity.create.mock.calls[0]?.[0])).not.toContain(token);
  });

  it("previews only safe invitation details and classifies unusable links", async () => {
    const valid = { email: "person@example.test", role: "EMPLOYEE", status: "PENDING", expiresAt: expiration, organization: { name: "Acme" } };
    const service = await loadService({ invitation: { findUnique: vi.fn(async () => valid) } });
    expect(await service.preview(token)).toEqual({ email: valid.email, role: valid.role, organizationName: "Acme", expiresAt: expiration });
    const expiredService = await loadService({ invitation: { findUnique: vi.fn(async () => ({ ...valid, expiresAt: new Date(Date.now() - 1000) })), updateMany: vi.fn(async () => ({ count: 1 })) } });
    await expect(expiredService.preview(token)).rejects.toMatchObject({ statusCode: 410, code: "INVITATION_EXPIRED" });
    const revokedService = await loadService({ invitation: { findUnique: vi.fn(async () => ({ ...valid, status: "REVOKED" })) } });
    await expect(revokedService.preview(token)).rejects.toMatchObject({ statusCode: 410, code: "INVITATION_REVOKED" });
    const acceptedService = await loadService({ invitation: { findUnique: vi.fn(async () => ({ ...valid, status: "ACCEPTED" })) } });
    await expect(acceptedService.preview(token)).rejects.toMatchObject({ statusCode: 409, code: "INVITATION_ALREADY_ACCEPTED" });
    const invalidService = await loadService({ invitation: { findUnique: vi.fn(async () => null) } });
    await expect(invalidService.preview(token)).rejects.toMatchObject({ statusCode: 404, code: "INVITATION_INVALID" });
  });

  it("uses an independent invitation limiter bucket", async () => {
    const limits = await import("../../src/middleware/auth-rate-limit.middleware.js");
    expect(limits.invitationAcceptanceRateLimiter).not.toBe(limits.registrationRateLimiter);
    expect(limits.invitationPreviewRateLimiter).not.toBe(limits.registrationRateLimiter);
  });
});
