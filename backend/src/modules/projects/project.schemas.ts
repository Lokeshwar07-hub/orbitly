import { z } from "zod";

export const projectIdParamsSchema = z.object({
  projectId: z.uuid(),
});

export const projectMemberParamsSchema = z.object({
  projectId: z.uuid(),
  membershipId: z.uuid(),
});

export const addProjectMemberSchema = z.object({
  membershipId: z.uuid(),
}).strict();

const optionalDateTime = z.iso.datetime().transform((value) => new Date(value)).nullable().optional();

export const createProjectSchema = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().max(5000).nullable().optional(),
  startDate: optionalDateTime,
  dueDate: optionalDateTime,
}).refine((data) => !data.startDate || !data.dueDate || data.startDate <= data.dueDate, {
  message: "Start date must be on or before the due date.",
  path: ["dueDate"],
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  description: z.string().max(5000).nullable().optional(),
  startDate: optionalDateTime,
  dueDate: optionalDateTime,
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: "At least one project field must be provided.",
}).refine((data) => !data.startDate || !data.dueDate || data.startDate <= data.dueDate, {
  message: "Start date must be on or before the due date.",
  path: ["dueDate"],
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
