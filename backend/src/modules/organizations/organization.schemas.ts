import { z } from "zod";

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(80),
}).strict();

export const organizationIdParamsSchema = z.object({
  organizationId: z.uuid(),
});
