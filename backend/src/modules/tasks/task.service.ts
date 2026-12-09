import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import type { OrganizationMembershipContext } from "../organizations/organization.types.js";
import type { CreateTaskInput, UpdateTaskInput, UpdateTaskStatusInput } from "./task.schemas.js";

const taskFields = {
  id: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  dueDate: true,
  isBlocked: true,
  blockReason: true,
  projectId: true,
  createdByMembershipId: true,
  createdAt: true,
  updatedAt: true,
} as const;

const taskDetailFields = {
  ...taskFields,
  assignments: {
    select: {
      id: true,
      assignedAt: true,
      projectMember: {
        select: {
          id: true,
          membership: { select: { id: true, role: true, user: { select: { id: true, name: true, email: true } } } },
        },
      },
    },
  },
} as const;

export class TaskService {
  constructor(private readonly prisma: PrismaClient) {}

  private async findAccessibleProject(membership: OrganizationMembershipContext, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: {
        id: projectId,
        organizationId: membership.organizationId,
        ...(membership.role === "EMPLOYEE"
          ? { members: { some: { membershipId: membership.id } } }
          : {}),
      },
      select: { id: true },
    });

    if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
    return project;
  }

  async listForProject(membership: OrganizationMembershipContext, projectId: string) {
    const project = await this.findAccessibleProject(membership, projectId);
    return this.prisma.task.findMany({
      where: {
        projectId: project.id,
        ...(membership.role === "EMPLOYEE"
          ? {
              assignments: {
                some: {
                  projectMember: { projectId: project.id, membershipId: membership.id },
                },
              },
            }
          : {}),
      },
      select: taskFields,
      orderBy: { createdAt: "desc" },
    });
  }

  async findForProject(
    membership: OrganizationMembershipContext,
    projectId: string,
    taskId: string,
  ) {
    const project = await this.findAccessibleProject(membership, projectId);
    const task = await this.prisma.task.findFirst({
      where: {
        id: taskId,
        projectId: project.id,
        project: { is: { id: project.id, organizationId: membership.organizationId } },
        ...(membership.role === "EMPLOYEE"
          ? {
              assignments: {
                some: {
                  projectMember: { projectId: project.id, membershipId: membership.id },
                },
              },
            }
          : {}),
      },
      select: taskDetailFields,
    });

    if (!task) throw new AppError(404, "TASK_NOT_FOUND", "Task not found.");
    return task;
  }

  async listMine(userId: string) {
    const memberships = await this.prisma.membership.findMany({
      where: { userId },
      select: { id: true },
    });
    const membershipIds = memberships.map(({ id }) => id);

    if (membershipIds.length === 0) return [];

    return this.prisma.task.findMany({
      where: {
        assignments: { some: { projectMember: { membershipId: { in: membershipIds } } } },
      },
      select: {
        ...taskFields,
        project: { select: { id: true, name: true, status: true, organization: { select: { id: true, name: true } } } },
      },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    });
  }

  async createForProject(
    membership: OrganizationMembershipContext,
    projectId: string,
    input: CreateTaskInput,
  ) {
    return this.prisma.$transaction(async (transaction) => {
      const currentMembership = await transaction.membership.findUnique({
        where: {
          userId_organizationId: {
            userId: membership.userId,
            organizationId: membership.organizationId,
          },
        },
        select: { id: true, role: true, organizationId: true },
      });
      if (!currentMembership || currentMembership.organizationId !== membership.organizationId) {
        throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
      }
      if (!this.canManageTasks(currentMembership.role)) {
        throw new AppError(403, "FORBIDDEN", "You do not have permission to create tasks.");
      }

      const project = await transaction.project.findFirst({
        where: { id: projectId, organizationId: currentMembership.organizationId },
        select: { id: true, status: true, dueDate: true },
      });
      if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
      if (project.status !== "ACTIVE") {
        throw new AppError(409, "PROJECT_NOT_ACTIVE", "Tasks can only be created in active projects.");
      }
      this.validateTaskDueDate(input.dueDate, project.dueDate);

      const task = await transaction.task.create({
        data: {
          title: input.title,
          description: input.description,
          dueDate: input.dueDate,
          priority: input.priority,
          isBlocked: input.isBlocked,
          blockReason: input.blockReason,
          projectId: project.id,
          createdByMembershipId: currentMembership.id,
        },
        select: taskFields,
      });
      await transaction.activity.create({ data: { action: "TASK_CREATED", details: { title: task.title }, organizationId: currentMembership.organizationId, actorUserId: membership.userId, actorMembershipId: currentMembership.id, projectId: project.id, taskId: task.id }, select: { id: true } });
      return task;
    });
  }

  async updateForProject(
    membership: OrganizationMembershipContext,
    projectId: string,
    taskId: string,
    input: UpdateTaskInput,
  ) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const currentMembership = await transaction.membership.findUnique({
          where: {
            userId_organizationId: {
              userId: membership.userId,
              organizationId: membership.organizationId,
            },
          },
          select: { id: true, role: true, organizationId: true },
        });
        if (!currentMembership || currentMembership.organizationId !== membership.organizationId) {
          throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
        }
        if (!this.canManageTasks(currentMembership.role)) {
          throw new AppError(403, "FORBIDDEN", "You do not have permission to edit task details.");
        }

        const project = await transaction.project.findFirst({
          where: { id: projectId, organizationId: currentMembership.organizationId },
          select: { id: true, status: true, dueDate: true },
        });
        if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
        if (project.status !== "ACTIVE") {
          throw new AppError(409, "PROJECT_NOT_ACTIVE", "Tasks can only be edited in active projects.");
        }

        const existing = await transaction.task.findFirst({
          where: {
            id: taskId,
            projectId: project.id,
            project: { is: { id: project.id, organizationId: currentMembership.organizationId } },
          },
          select: { id: true, dueDate: true },
        });
        if (!existing) throw new AppError(404, "TASK_NOT_FOUND", "Task not found.");

        const effectiveDueDate = input.dueDate === undefined ? existing.dueDate : input.dueDate;
        this.validateTaskDueDate(effectiveDueDate, project.dueDate);

        const update = await transaction.task.updateMany({
          where: { id: existing.id, projectId: project.id },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
            ...(input.priority !== undefined ? { priority: input.priority } : {}),
            ...(input.isBlocked !== undefined ? { isBlocked: input.isBlocked } : {}),
            ...(input.blockReason !== undefined ? { blockReason: input.blockReason } : {}),
          },
        });
        if (update.count === 0) throw new AppError(404, "TASK_NOT_FOUND", "Task not found.");

        const updated = await transaction.task.findFirst({
          where: { id: existing.id, projectId: project.id },
          select: taskFields,
        });
        if (!updated) throw new AppError(404, "TASK_NOT_FOUND", "Task not found.");
        await transaction.activity.create({ data: { action: "TASK_UPDATED", details: { fields: Object.keys(input) }, organizationId: currentMembership.organizationId, actorUserId: membership.userId, actorMembershipId: currentMembership.id, projectId: project.id, taskId: existing.id }, select: { id: true } });
        return updated;
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (this.isPrismaErrorCode(error, "P2034")) {
        throw new AppError(409, "TASK_UPDATE_CONFLICT", "Task or project changed before this update could complete.");
      }
      throw error;
    }
  }

  async updateStatusForMembership(
    membership: OrganizationMembershipContext,
    projectId: string,
    taskId: string,
    nextStatus: UpdateTaskStatusInput["status"],
  ) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const currentMembership = await transaction.membership.findUnique({
          where: {
            userId_organizationId: {
              userId: membership.userId,
              organizationId: membership.organizationId,
            },
          },
          select: { id: true, userId: true, role: true, organizationId: true },
        });
        if (!currentMembership || currentMembership.organizationId !== membership.organizationId) {
          throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
        }

        const project = await transaction.project.findFirst({
          where: { id: projectId, organizationId: currentMembership.organizationId },
          select: { id: true, status: true },
        });
        if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
        if (project.status !== "ACTIVE") {
          throw new AppError(409, "PROJECT_NOT_ACTIVE", "Tasks can only be changed in active projects.");
        }

        const canManageAnyTask = this.canManageTasks(currentMembership.role);
        const task = await transaction.task.findFirst({
          where: {
            id: taskId,
            projectId: project.id,
            project: { is: { id: project.id, organizationId: currentMembership.organizationId } },
            ...(!canManageAnyTask
              ? {
                  assignments: {
                    some: {
                      projectMember: {
                        projectId: project.id,
                        membershipId: currentMembership.id,
                        membership: { is: { organizationId: currentMembership.organizationId } },
                      },
                    },
                  },
                }
              : {}),
          },
          select: { id: true, status: true, isBlocked: true },
        });
        if (!task) throw new AppError(404, "TASK_NOT_FOUND", "Task not found.");

        if (!this.isAllowedStatusTransition(task.status, nextStatus, canManageAnyTask)) {
          throw new AppError(409, "TASK_STATUS_TRANSITION_INVALID", "This task status transition is not allowed.");
        }
        if (nextStatus === "DONE" && task.isBlocked) {
          throw new AppError(409, "TASK_BLOCKED", "A blocked task cannot be marked done.");
        }

        const updated = await transaction.task.updateMany({
          where: { id: task.id, projectId: project.id, status: task.status },
          data: { status: nextStatus },
        });
        if (updated.count !== 1) {
          throw new AppError(409, "TASK_STATUS_CONFLICT", "Task status changed before this update could complete.");
        }

        await transaction.activity.create({
          data: {
            action: "TASK_STATUS_CHANGED",
            details: { from: task.status, to: nextStatus },
            organizationId: currentMembership.organizationId,
            actorUserId: currentMembership.userId,
            actorMembershipId: currentMembership.id,
            projectId: project.id,
            taskId: task.id,
          },
          select: { id: true },
        });

        const updatedTask = await transaction.task.findFirst({
          where: { id: task.id, projectId: project.id, project: { is: { organizationId: currentMembership.organizationId } } },
          select: taskFields,
        });
        if (!updatedTask) throw new AppError(404, "TASK_NOT_FOUND", "Task not found.");
        return updatedTask;
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (this.isPrismaErrorCode(error, "P2034")) {
        throw new AppError(409, "TASK_STATUS_CONFLICT", "Task or project changed before this update could complete.");
      }
      throw error;
    }
  }

  async assignProjectMember(
    membership: OrganizationMembershipContext,
    projectId: string,
    taskId: string,
    projectMemberId: string,
  ) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const currentMembership = await this.findCurrentManagerMembership(transaction, membership);
        const project = await transaction.project.findFirst({
          where: { id: projectId, organizationId: currentMembership.organizationId },
          select: { id: true, status: true },
        });
        if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
        this.requireActiveProject(project.status);

        const task = await transaction.task.findFirst({
          where: {
            id: taskId,
            projectId: project.id,
            project: { is: { id: project.id, organizationId: currentMembership.organizationId } },
          },
          select: { id: true },
        });
        if (!task) throw new AppError(404, "TASK_NOT_FOUND", "Task not found.");

        const projectMember = await transaction.projectMember.findFirst({
          where: {
            id: projectMemberId,
            projectId: project.id,
            membership: { is: { organizationId: currentMembership.organizationId } },
          },
          select: { id: true },
        });
        if (!projectMember) throw new AppError(404, "PROJECT_MEMBER_NOT_FOUND", "Project member not found.");

        const assignment = await transaction.taskAssignment.create({
          data: { taskId: task.id, projectMemberId: projectMember.id },
          select: { id: true, taskId: true, projectMemberId: true, assignedAt: true },
        });
        await transaction.activity.create({ data: { action: "TASK_ASSIGNED", details: {}, organizationId: currentMembership.organizationId, actorUserId: membership.userId, actorMembershipId: currentMembership.id, projectId: project.id, taskId: task.id }, select: { id: true } });
        return assignment;
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (this.isPrismaErrorCode(error, "P2002")) {
        throw new AppError(409, "TASK_ASSIGNMENT_EXISTS", "This project member is already assigned to the task.");
      }
      if (this.isPrismaErrorCode(error, "P2034")) {
        throw new AppError(409, "TASK_ASSIGNMENT_CONFLICT", "Task assignment changed before this operation could complete.");
      }
      throw error;
    }
  }

  async removeProjectMemberAssignment(
    membership: OrganizationMembershipContext,
    projectId: string,
    taskId: string,
    projectMemberId: string,
  ) {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const currentMembership = await this.findCurrentManagerMembership(transaction, membership);
        const project = await transaction.project.findFirst({
          where: { id: projectId, organizationId: currentMembership.organizationId },
          select: { id: true, status: true },
        });
        if (!project) throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
        this.requireActiveProject(project.status);

        const task = await transaction.task.findFirst({
          where: {
            id: taskId,
            projectId: project.id,
            project: { is: { id: project.id, organizationId: currentMembership.organizationId } },
          },
          select: { id: true },
        });
        if (!task) throw new AppError(404, "TASK_NOT_FOUND", "Task not found.");

        const assignment = await transaction.taskAssignment.findFirst({
          where: {
            taskId: task.id,
            projectMemberId,
            task: { is: { projectId: project.id, project: { is: { organizationId: currentMembership.organizationId } } } },
            projectMember: { is: { projectId: project.id, membership: { is: { organizationId: currentMembership.organizationId } } } },
          },
          select: { id: true },
        });
        if (!assignment) throw new AppError(404, "TASK_ASSIGNMENT_NOT_FOUND", "Task assignment not found.");

        const deleted = await transaction.taskAssignment.deleteMany({ where: { id: assignment.id } });
        if (deleted.count === 0) throw new AppError(404, "TASK_ASSIGNMENT_NOT_FOUND", "Task assignment not found.");
        await transaction.activity.create({ data: { action: "TASK_UNASSIGNED", details: {}, organizationId: currentMembership.organizationId, actorUserId: membership.userId, actorMembershipId: currentMembership.id, projectId: project.id, taskId: task.id }, select: { id: true } });
        return { taskId: task.id, projectMemberId };
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      if (this.isPrismaErrorCode(error, "P2034")) {
        throw new AppError(409, "TASK_ASSIGNMENT_CONFLICT", "Task assignment changed before this operation could complete.");
      }
      throw error;
    }
  }

  private async findCurrentManagerMembership(
    transaction: Prisma.TransactionClient,
    membership: OrganizationMembershipContext,
  ) {
    const currentMembership = await transaction.membership.findUnique({
      where: {
        userId_organizationId: {
          userId: membership.userId,
          organizationId: membership.organizationId,
        },
      },
      select: { id: true, role: true, organizationId: true },
    });
    if (!currentMembership || currentMembership.organizationId !== membership.organizationId) {
      throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.");
    }
    if (!this.canManageTasks(currentMembership.role)) {
      throw new AppError(403, "FORBIDDEN", "You do not have permission to manage task assignments.");
    }
    return currentMembership;
  }

  private requireActiveProject(status: string) {
    if (status !== "ACTIVE") {
      throw new AppError(409, "PROJECT_NOT_ACTIVE", "Task assignments can only change in active projects.");
    }
  }

  private canManageTasks(role: OrganizationMembershipContext["role"]) {
    return role === "ADMIN" || role === "TEAM_LEAD";
  }

  private isAllowedStatusTransition(
    current: string,
    next: UpdateTaskStatusInput["status"],
    canManageAnyTask: boolean,
  ) {
    if (current === "TODO") return next === "IN_PROGRESS";
    if (current === "IN_PROGRESS") return next === "TODO" || next === "IN_REVIEW";
    if (current === "IN_REVIEW") return next === "IN_PROGRESS" || next === "DONE";
    if (current === "DONE") return canManageAnyTask && next === "IN_PROGRESS";
    return false;
  }

  private validateTaskDueDate(taskDueDate: Date | null | undefined, projectDueDate: Date | null) {
    if (taskDueDate && projectDueDate && taskDueDate > projectDueDate) {
      throw new AppError(400, "VALIDATION_ERROR", "Task due date cannot be later than the project due date.");
    }
  }

  private isPrismaErrorCode(error: unknown, code: string) {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
  }
}
