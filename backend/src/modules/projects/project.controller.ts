import type { RequestHandler } from "express";
import { AppError } from "../../middleware/error.middleware.js";
import { addProjectMemberSchema, createProjectSchema, projectIdParamsSchema, projectMemberParamsSchema, updateProjectSchema } from "./project.schemas.js";
import { ProjectService } from "./project.service.js";
import type { PrismaClient } from "../../generated/prisma/client.js";

export function createProjectController(prisma: PrismaClient) {
  const service = new ProjectService(prisma);

  const create: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedBody = createProjectSchema.safeParse(req.body);
    if (!parsedBody.success) throw new AppError(400, "VALIDATION_ERROR", parsedBody.error.issues[0]?.message ?? "Project details are invalid.");

    const project = await service.createForMembership(membership, parsedBody.data);
    res.status(201).json({ status: "success", data: { project } });
  };

  const list: RequestHandler = async (_req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const projects = await service.listForMembership(membership);
    res.status(200).json({ status: "success", data: { projects } });
  };

  const getById: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectIdParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project ID is invalid.");

    const project = await service.findForMembership(membership, parsedParams.data.projectId);
    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");

    res.status(200).json({ status: "success", data: { project } });
  };

  const update: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectIdParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project ID is invalid.");

    const parsedBody = updateProjectSchema.safeParse(req.body);
    if (!parsedBody.success) throw new AppError(400, "VALIDATION_ERROR", parsedBody.error.issues[0]?.message ?? "Project details are invalid.");

    const project = await service.updateForMembership(membership, parsedParams.data.projectId, parsedBody.data);
    res.status(200).json({ status: "success", data: { project } });
  };

  const archive: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectIdParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project ID is invalid.");

    const project = await service.archiveForMembership(membership, parsedParams.data.projectId);
    res.status(200).json({ status: "success", data: { project } });
  };

  const restore: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectIdParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project ID is invalid.");

    const project = await service.restoreForMembership(membership, parsedParams.data.projectId);
    res.status(200).json({ status: "success", data: { project } });
  };

  const addMember: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectIdParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project ID is invalid.");
    const parsedBody = addProjectMemberSchema.safeParse(req.body);
    if (!parsedBody.success) throw new AppError(400, "VALIDATION_ERROR", "Project member details are invalid.");

    const projectMember = await service.addMemberForMembership(
      membership,
      parsedParams.data.projectId,
      parsedBody.data.membershipId,
    );
    res.status(201).json({ status: "success", data: { projectMember } });
  };

  const listMembers: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    const parsedParams = projectIdParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project ID is invalid.");
    const members = await service.listMembersForMembership(membership, parsedParams.data.projectId);
    res.status(200).json({ status: "success", data: { members } });
  };

  const removeMember: RequestHandler = async (req, res) => {
    const membership = res.locals.organizationMembership;
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");

    const parsedParams = projectMemberParamsSchema.safeParse(req.params);
    if (!parsedParams.success) throw new AppError(400, "VALIDATION_ERROR", "Project or membership ID is invalid.");

    const result = await service.removeMemberForMembership(
      membership,
      parsedParams.data.projectId,
      parsedParams.data.membershipId,
    );
    res.status(200).json({ status: "success", data: result });
  };

  return { create, list, getById, update, archive, restore, listMembers, addMember, removeMember };
}
