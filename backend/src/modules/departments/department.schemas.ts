import { z } from "zod";

export const departmentIdParamsSchema = z.object({
  organizationId: z.uuid(),
  departmentId: z.uuid(),
});

export const departmentMemberParamsSchema = departmentIdParamsSchema.extend({ membershipId: z.uuid() });

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2, "Department name must contain at least 2 characters.").max(80),
}).strict();

export const updateDepartmentSchema = createDepartmentSchema;

