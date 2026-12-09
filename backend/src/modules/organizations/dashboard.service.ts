import type { Prisma, PrismaClient } from "../../generated/prisma/client.js";
import type { OrganizationMembershipContext } from "./organization.types.js";
import type { DashboardQuery } from "./dashboard.schemas.js";

export class DashboardService {
  constructor(private readonly prisma: PrismaClient) {}

  async getForMembership(membership: OrganizationMembershipContext, range: DashboardQuery = {}) {
    const now = new Date();
    const weekEnd = new Date(now);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const fromDate = range.from ? new Date(`${range.from}T00:00:00.000Z`) : undefined;
    const toExclusive = range.to ? new Date(`${range.to}T00:00:00.000Z`) : undefined;
    if (toExclusive) toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
    const dueDateRange = {
      ...(fromDate ? { gte: fromDate } : {}),
      ...(toExclusive ? { lt: toExclusive } : {}),
    };
    const filteredDueDates = Object.keys(dueDateRange).length ? { dueDate: dueDateRange } : {};
    const employeeProjectScope: Prisma.ProjectWhereInput = membership.role === "EMPLOYEE"
      ? { members: { some: { membershipId: membership.id } } }
      : {};
    const projectWhere: Prisma.ProjectWhereInput = { organizationId: membership.organizationId, ...employeeProjectScope };
    const taskWhere: Prisma.TaskWhereInput = {
      project: { is: projectWhere },
      ...filteredDueDates,
      ...(membership.role === "EMPLOYEE"
        ? { assignments: { some: { projectMember: { membershipId: membership.id } } } }
        : {}),
    };
    const activityWhere: Prisma.ActivityWhereInput = {
      organizationId: membership.organizationId,
      ...(membership.role === "EMPLOYEE"
        ? {
            OR: [
              { taskId: null, project: { is: projectWhere } },
              {
                task: {
                  is: {
                    project: { is: projectWhere },
                    assignments: { some: { projectMember: { membershipId: membership.id } } },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const upcomingDueDate = range.from || range.to
      ? { ...dueDateRange, gte: fromDate && fromDate > now ? fromDate : now }
      : { gte: now, lte: weekEnd };
    const upcomingWhere: Prisma.TaskWhereInput = {
      ...taskWhere,
      status: { not: "DONE" },
      dueDate: upcomingDueDate,
    };
    const [projects, taskGroups, totalTasks, assignedTasks, overdueTasks, upcomingCount, upcomingTasks, activities, memberships] = await Promise.all([
      this.prisma.project.groupBy({ by: ["status"], where: projectWhere, _count: { _all: true } }),
      this.prisma.task.groupBy({ by: ["status"], where: taskWhere, _count: { _all: true } }),
      this.prisma.task.count({ where: taskWhere }),
      this.prisma.task.count({ where: { project: { is: { organizationId: membership.organizationId } }, ...filteredDueDates, assignments: { some: { projectMember: { membershipId: membership.id } } } } }),
      this.prisma.task.count({ where: { ...taskWhere, status: { not: "DONE" }, dueDate: { lt: now } } }),
      this.prisma.task.count({ where: upcomingWhere }),
      this.prisma.task.findMany({
        where: upcomingWhere,
        select: { id: true, title: true, dueDate: true, status: true, projectId: true, project: { select: { name: true } } },
        orderBy: { dueDate: "asc" }, take: 5,
      }),
      this.prisma.activity.findMany({
        where: activityWhere,
        select: { id: true, action: true, details: true, createdAt: true, actor: { select: { name: true } }, project: { select: { id: true, name: true } }, task: { select: { id: true, title: true, projectId: true } } },
        orderBy: { createdAt: "desc" }, take: 8,
      }),
      this.prisma.membership.findMany({
        where: { organizationId: membership.organizationId, ...(membership.role === "EMPLOYEE" ? { id: membership.id } : {}) },
        select: {
          id: true,
          role: true,
          user: { select: { name: true } },
          projectMemberships: {
            where: { project: { is: projectWhere } },
            select: {
              assignments: {
                where: { task: { is: { project: { is: projectWhere }, ...filteredDueDates } } },
                select: { task: { select: { id: true, status: true, dueDate: true } } },
              },
            },
          },
        },
      }),
    ]);

    const projectCounts = { ACTIVE: 0, COMPLETED: 0, ARCHIVED: 0 };
    for (const group of projects) projectCounts[group.status] = group._count._all;
    const taskCounts = { TODO: 0, IN_PROGRESS: 0, IN_REVIEW: 0, DONE: 0 };
    for (const group of taskGroups) taskCounts[group.status] = group._count._all;

    const workload = memberships.map((member) => {
      const tasks = new Map<string, { status: string; dueDate: Date | null }>();
      for (const projectMembership of member.projectMemberships) {
        for (const assignment of projectMembership.assignments) {
          tasks.set(assignment.task.id, assignment.task);
        }
      }
      const assignments = [...tasks.values()];
      const open = assignments.filter((task) => task.status !== "DONE");
      return {
        membershipId: member.id,
        memberName: member.user.name,
        role: member.role,
        assignedTasks: assignments.length,
        inProgressTasks: assignments.filter((task) => task.status === "IN_PROGRESS").length,
        overdueTasks: open.filter((task) => task.dueDate !== null && task.dueDate < now).length,
        completedTasks: assignments.filter((task) => task.status === "DONE").length,
      };
    });

    return {
      projects: { total: Object.values(projectCounts).reduce((sum, count) => sum + count, 0), byStatus: projectCounts },
      tasks: { total: totalTasks, byStatus: taskCounts, assignedToMe: assignedTasks, overdue: overdueTasks, upcomingCount, upcoming: upcomingTasks },
      activity: activities,
      workload,
    };
  }
}
