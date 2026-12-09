import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import { TaskService } from "./task.service.js";
import {
  createTaskSchema,
  createTaskAssignmentSchema,
  projectTaskDetailParamsSchema,
  projectTaskParamsSchema,
  taskAssignmentParamsSchema,
  taskStatusSchema,
  updateTaskSchema,
} from "./task.schemas.js";

export function createTaskController(prisma: PrismaClient) {
  const service = new TaskService(prisma);

  const listForProject: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectTaskParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project ID is invalid.");

    const tasks = await service.listForProject(membership, parsedParams.data.projectId);
    res.status(200).json({ status: "success", data: { tasks } });
  };

  const listMine: RequestHandler = async (req, res) => {
    const userId = req.session.userId;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
    const tasks = await service.listMine(userId);
    res.status(200).json({ status: "success", data: { tasks } });
  };

  const getForProject: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectTaskDetailParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project or task ID is invalid.");

    const task = await service.findForProject(
      membership,
      parsedParams.data.projectId,
      parsedParams.data.taskId,
    );
    res.status(200).json({ status: "success", data: { task } });
  };

  const createForProject: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectTaskParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project ID is invalid.");
    const parsedBody = createTaskSchema.safeParse(req.body);
    if (!parsedBody.success) {
      throw new AppError(400, "VALIDATION_ERROR", parsedBody.error.issues[0]?.message ?? "Task details are invalid.");
    }

    const task = await service.createForProject(membership, parsedParams.data.projectId, parsedBody.data);
    res.status(201).json({ status: "success", data: { task } });
  };

  const updateForProject: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectTaskDetailParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project or task ID is invalid.");
    const parsedBody = updateTaskSchema.safeParse(req.body);
    if (!parsedBody.success) {
      throw new AppError(400, "VALIDATION_ERROR", parsedBody.error.issues[0]?.message ?? "Task details are invalid.");
    }

    const task = await service.updateForProject(
      membership,
      parsedParams.data.projectId,
      parsedParams.data.taskId,
      parsedBody.data,
    );
    res.status(200).json({ status: "success", data: { task } });
  };

  const updateStatus: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectTaskDetailParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project or task ID is invalid.");
    const parsedBody = taskStatusSchema.safeParse(req.body);
    if (!parsedBody.success) throw new AppError(400, "VALIDATION_ERROR", "Task status is invalid.");

    const task = await service.updateStatusForMembership(
      membership,
      parsedParams.data.projectId,
      parsedParams.data.taskId,
      parsedBody.data.status,
    );
    res.status(200).json({ status: "success", data: { task } });
  };

  const assignProjectMember: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectTaskDetailParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project or task ID is invalid.");
    const parsedBody = createTaskAssignmentSchema.safeParse(req.body);
    if (!parsedBody.success) throw new AppError(400, "VALIDATION_ERROR", "Assignment details are invalid.");

    const assignment = await service.assignProjectMember(
      membership,
      parsedParams.data.projectId,
      parsedParams.data.taskId,
      parsedBody.data.projectMemberId,
    );
    res.status(201).json({ status: "success", data: { assignment } });
  };

  const removeProjectMemberAssignment: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = taskAssignmentParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project, task, or project member ID is invalid.");

    const result = await service.removeProjectMemberAssignment(
      membership,
      parsedParams.data.projectId,
      parsedParams.data.taskId,
      parsedParams.data.projectMemberId,
    );
    res.status(200).json({ status: "success", data: result });
  };

  return { listMine, listForProject, getForProject, createForProject, updateForProject, updateStatus, assignProjectMember, removeProjectMemberAssignment };
}
