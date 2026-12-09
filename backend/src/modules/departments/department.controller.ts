import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import { DepartmentService } from "./department.service.js";
import { createDepartmentSchema, departmentIdParamsSchema, departmentMemberParamsSchema, updateDepartmentSchema } from "./department.schemas.js";
import type { OrganizationMembershipContext } from "../organizations/organization.types.js";

function membershipFor(res: Parameters<RequestHandler>[1]): OrganizationMembershipContext {
  const membership = res.locals.organizationMembership as OrganizationMembershipContext | undefined;
  if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
  return membership;
}

export function createDepartmentController(prisma: PrismaClient) {
  const service = new DepartmentService(prisma);
  const list: RequestHandler = async (_req, res) => {
    const membership = membershipFor(res);
    const departments = await service.list(membership);
    res.status(200).json({ status: "success", data: { departments } });
  };
  const get: RequestHandler = async (req, res) => {
    const parsed = departmentIdParamsSchema.safeParse(req.params);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Department ID is invalid.");
    const department = await service.get(membershipFor(res), parsed.data.departmentId);
    if (!department) throw new AppError(404, "DEPARTMENT_NOT_FOUND", "Department not found.");
    res.status(200).json({ status: "success", data: { department } });
  };
  const create: RequestHandler = async (req, res) => {
    const parsed = createDepartmentSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Department details are invalid.");
    const department = await service.create(membershipFor(res), parsed.data);
    res.status(201).json({ status: "success", data: { department } });
  };
  const update: RequestHandler = async (req, res) => {
    const params = departmentIdParamsSchema.safeParse(req.params);
    if (!params.success) throw new AppError(400, "VALIDATION_ERROR", "Department ID is invalid.");
    const body = updateDepartmentSchema.safeParse(req.body);
    if (!body.success) throw new AppError(400, "VALIDATION_ERROR", body.error.issues[0]?.message ?? "Department details are invalid.");
    const department = await service.update(membershipFor(res), params.data.departmentId, body.data);
    res.status(200).json({ status: "success", data: { department } });
  };
  const remove: RequestHandler = async (req, res) => {
    const params = departmentIdParamsSchema.safeParse(req.params);
    if (!params.success) throw new AppError(400, "VALIDATION_ERROR", "Department ID is invalid.");
    const result = await service.remove(membershipFor(res), params.data.departmentId);
    res.status(200).json({ status: "success", data: { department: result } });
  };
  const addMember: RequestHandler = async (req, res) => {
    const params = departmentMemberParamsSchema.safeParse(req.params);
    if (!params.success) throw new AppError(400, "VALIDATION_ERROR", "Department or membership ID is invalid.");
    const result = await service.addMember(membershipFor(res), params.data.departmentId, params.data.membershipId);
    res.status(200).json({ status: "success", data: { membership: result } });
  };
  const removeMember: RequestHandler = async (req, res) => {
    const params = departmentMemberParamsSchema.safeParse(req.params);
    if (!params.success) throw new AppError(400, "VALIDATION_ERROR", "Department or membership ID is invalid.");
    const result = await service.removeMember(membershipFor(res), params.data.departmentId, params.data.membershipId);
    res.status(200).json({ status: "success", data: { membership: result } });
  };
  return { list, get, create, update, remove, addMember, removeMember };
}
