import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { OrganizationMembershipContext } from "./organization.types.js";

const taskStatuses = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
const projectStatuses = ["ACTIVE", "COMPLETED", "ARCHIVED"] as const;

export class ReportsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getForMembership(membership: OrganizationMembershipContext) {
    const isEmployee = membership.role === "EMPLOYEE";
    const projectWhere: Prisma.ProjectWhereInput = {
      organizationId: membership.organizationId,
      ...(isEmployee ? { members: { some: { membershipId: membership.id } } } : {}),
    };
    const projects = await this.prisma.project.findMany({
      where: projectWhere,
      select: { id: true, name: true, status: true },
      orderBy: { name: "asc" },
    });
    const projectIds = projects.map((project) => project.id);
    const now = new Date();
    const taskWhere: Prisma.TaskWhereInput = {
      projectId: { in: projectIds },
      ...(isEmployee ? { assignments: { some: { projectMember: { membershipId: membership.id, projectId: { in: projectIds } } } } } : {}),
    };

    const [taskGroups, overdueTasks, organizationMembers, projectMembers] = await Promise.all([
      this.prisma.task.groupBy({ by: ["projectId", "status"], where: taskWhere, _count: { _all: true } }),
      this.prisma.task.count({ where: { ...taskWhere, status: { not: "DONE" }, dueDate: { lt: now } } }),
      this.prisma.membership.findMany({
        where: { organizationId: membership.organizationId, ...(isEmployee ? { id: membership.id } : {}) },
        select: { id: true, role: true, user: { select: { name: true } }, department: { select: { name: true } } },
        orderBy: { user: { name: "asc" } },
      }),
      projectIds.length ? this.prisma.projectMember.findMany({
        where: {
          projectId: { in: projectIds },
          membership: { is: { organizationId: membership.organizationId, ...(isEmployee ? { id: membership.id } : {}) } },
        },
        select: {
          membershipId: true,
          assignments: {
            where: { task: { is: { projectId: { in: projectIds } } } },
            select: { task: { select: { id: true, status: true, dueDate: true } } },
          },
        },
      }) : Promise.resolve([]),
    ]);

    const byStatus = Object.fromEntries(taskStatuses.map((status) => [status, 0])) as Record<(typeof taskStatuses)[number], number>;
    const perProject = new Map<string, { totalTasks: number; completedTasks: number }>();
    for (const group of taskGroups) {
      const count = group._count._all;
      byStatus[group.status] += count;
      const current = perProject.get(group.projectId) ?? { totalTasks: 0, completedTasks: 0 };
      current.totalTasks += count;
      if (group.status === "DONE") current.completedTasks += count;
      perProject.set(group.projectId, current);
    }
    const projectByStatus = Object.fromEntries(projectStatuses.map((status) => [status, 0])) as Record<(typeof projectStatuses)[number], number>;
    for (const project of projects) projectByStatus[project.status] += 1;

    const workloadByMembership = new Map<string, Map<string, { status: string; dueDate: Date | null }>>();
    for (const projectMember of projectMembers) {
      const assignments = workloadByMembership.get(projectMember.membershipId) ?? new Map();
      for (const { task } of projectMember.assignments) assignments.set(task.id, { status: task.status, dueDate: task.dueDate });
      workloadByMembership.set(projectMember.membershipId, assignments);
    }
    const workload = organizationMembers.map((member) => {
      const assignments = [...(workloadByMembership.get(member.id)?.values() ?? [])];
      const openAssignments = assignments.filter((task) => task.status !== "DONE");
      return {
        membershipId: member.id,
        memberName: member.user.name,
        role: member.role,
        departmentName: member.department?.name ?? null,
        assignedTasks: assignments.length,
        openTasks: openAssignments.length,
        overdueTasks: openAssignments.filter((task) => task.dueDate !== null && task.dueDate < now).length,
      };
    });

    const totalTasks = taskStatuses.reduce((sum, status) => sum + byStatus[status], 0);
    return {
      projects: {
        total: projects.length,
        byStatus: projectByStatus,
        progress: projects.map((project) => {
          const counts = perProject.get(project.id) ?? { totalTasks: 0, completedTasks: 0 };
          return { id: project.id, name: project.name, status: project.status, ...counts, completionRate: counts.totalTasks ? Math.round((counts.completedTasks / counts.totalTasks) * 100) : 0 };
        }),
      },
      tasks: {
        total: totalTasks,
        byStatus,
        completionRate: totalTasks ? Math.round((byStatus.DONE / totalTasks) * 100) : 0,
        overdue: overdueTasks,
        completedWithinPeriod: null as null,
      },
      workload,
      reportingNote: "Completion dates are not stored separately from general task updates, so completed-within-period totals are unavailable.",
    };
  }
}
