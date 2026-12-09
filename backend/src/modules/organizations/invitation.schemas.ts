import { z } from "zod";

export const organizationMembersParamsSchema = z.object({ organizationId: z.uuid() });
export const invitationParamsSchema = z.object({ organizationId: z.uuid(), invitationId: z.uuid() });
export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  role: z.enum(["TEAM_LEAD", "EMPLOYEE"]),
}).strict();
export const acceptInvitationSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "Invitation token is invalid."),
  name: z.string().trim().min(1).max(100).optional(),
  password: z.string().min(8).max(128).optional(),
}).strict();
export const invitationPreviewSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict();
export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
