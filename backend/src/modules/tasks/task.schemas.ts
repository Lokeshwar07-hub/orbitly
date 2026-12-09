import { z } from "zod";

export const projectTaskParamsSchema = z.object({
  projectId: z.uuid(),
});

export const projectTaskDetailParamsSchema = z.object({
  projectId: z.uuid(),
  taskId: z.uuid(),
});

export const taskAssignmentParamsSchema = z.object({
  projectId: z.uuid(),
  taskId: z.uuid(),
  projectMemberId: z.uuid(),
});

export const createTaskAssignmentSchema = z.object({
  projectMemberId: z.uuid(),
}).strict();

export const taskStatusSchema = z.object({
  status: z.enum(["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"]),
}).strict();

const optionalDateTime = z.iso.datetime().transform((value) => new Date(value)).nullable().optional();

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required.").max(200, "Task title must be 200 characters or fewer."),
  description: z.string().max(5000, "Description must be 5000 characters or fewer.").nullable().optional(),
  dueDate: optionalDateTime,
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  isBlocked: z.boolean().optional(),
  blockReason: z.string().max(1000, "Block reason must be 1000 characters or fewer.").nullable().optional(),
}).strict();

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required.").max(200, "Task title must be 200 characters or fewer.").optional(),
  description: z.string().max(5000, "Description must be 5000 characters or fewer.").nullable().optional(),
  dueDate: optionalDateTime,
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
  isBlocked: z.boolean().optional(),
  blockReason: z.string().max(1000, "Block reason must be 1000 characters or fewer.").nullable().optional(),
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: "At least one task detail must be provided.",
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type UpdateTaskStatusInput = z.infer<typeof taskStatusSchema>;
