import { beforeEach, describe, expect, it, vi } from "vitest";

const organizationId = "11111111-1111-4111-8111-111111111111";
const membership = (role: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE") => ({ id: "membership-current", userId: "user-current", organizationId, role });

function makePrisma() {
  return {
    project: { groupBy: vi.fn(async () => [{ status: "ACTIVE", _count: { _all: 2 } }, { status: "ARCHIVED", _count: { _all: 1 } }]) },
    task: {
      groupBy: vi.fn(async () => [
        { status: "TODO", _count: { _all: 2 } }, { status: "IN_PROGRESS", _count: { _all: 3 } },
        { status: "IN_REVIEW", _count: { _all: 4 } }, { status: "DONE", _count: { _all: 5 } },
      ]),
      count: vi.fn(async () => 7),
      findMany: vi.fn(async () => [{ id: "upcoming-task", title: "Release", dueDate: new Date(), status: "TODO", projectId: "project-a", project: { name: "Alpha" } }]),
    },
    activity: { findMany: vi.fn(async () => [{ id: "activity-a", action: "TASK_STATUS_CHANGED", createdAt: new Date(), actor: { name: "Member" }, project: { id: "project-a", name: "Alpha" }, task: { id: "task-a", title: "Release", projectId: "project-a" } }]) },
    membership: { findMany: vi.fn(async () => []) },
  };
}

describe("DashboardService", () => {
  beforeEach(() => vi.useRealTimers());

  it.each(["ADMIN", "TEAM_LEAD"] as const)("returns organization-scoped totals for %s", async (role) => {
    const prisma = makePrisma();
    const { DashboardService } = await import("../../src/modules/organizations/dashboard.service.js");
    const result = await new DashboardService(prisma as never).getForMembership(membership(role) as never);

    expect(prisma.project.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId } }));
    expect(prisma.task.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { project: { is: { organizationId } } } }));
    expect(result.projects).toEqual({ total: 3, byStatus: { ACTIVE: 2, COMPLETED: 0, ARCHIVED: 1 } });
    expect(result.tasks).toMatchObject({ total: 7, byStatus: { TODO: 2, IN_PROGRESS: 3, IN_REVIEW: 4, DONE: 5 }, assignedToMe: 7, overdue: 7, upcomingCount: 7 });
    expect(result.tasks.upcoming).toHaveLength(1);
    expect(result.activity).toHaveLength(1);
    expect(prisma.activity.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId } }));
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId } }));
    expect(result.workload).toEqual([]);
  });

  it("limits employee metrics and activity to visible projects and assigned tasks", async () => {
    const prisma = makePrisma();
    const { DashboardService } = await import("../../src/modules/organizations/dashboard.service.js");
    await new DashboardService(prisma as never).getForMembership(membership("EMPLOYEE") as never);
    expect(prisma.project.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId, members: { some: { membershipId: "membership-current" } } } }));
    expect(prisma.task.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: {
      project: { is: { organizationId, members: { some: { membershipId: "membership-current" } } } },
      assignments: { some: { projectMember: { membershipId: "membership-current" } } },
    } }));
    expect(prisma.task.count).toHaveBeenCalledWith(expect.objectContaining({ where: {
      project: { is: { organizationId } },
      assignments: { some: { projectMember: { membershipId: "membership-current" } } },
    } }));
    expect(prisma.activity.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      organizationId,
      OR: [
        { taskId: null, project: { is: { organizationId, members: { some: { membershipId: "membership-current" } } } } },
        { task: { is: {
          project: { is: { organizationId, members: { some: { membershipId: "membership-current" } } } },
          assignments: { some: { projectMember: { membershipId: "membership-current" } } },
        } } },
      ],
    } }));
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId, id: "membership-current" } }));
  });

  it("calculates overdue and upcoming task queries with a seven-day window", async () => {
    const prisma = makePrisma();
    const { DashboardService } = await import("../../src/modules/organizations/dashboard.service.js");
    const before = Date.now();
    await new DashboardService(prisma as never).getForMembership(membership("ADMIN") as never);
    const overdue = prisma.task.count.mock.calls.find(([args]) => "dueDate" in args.where && "lt" in args.where.dueDate);
    expect(overdue?.[0].where).toMatchObject({ status: { not: "DONE" }, dueDate: { lt: expect.any(Date) } });
    const upcomingCount = prisma.task.count.mock.calls.find(([args]) => "dueDate" in args.where && "gte" in args.where.dueDate);
    expect(upcomingCount?.[0].where).toMatchObject({ status: { not: "DONE" }, dueDate: { gte: expect.any(Date), lte: expect.any(Date) } });
    const upcoming = prisma.task.findMany.mock.calls[0][0];
    expect(upcoming.where).toMatchObject({ status: { not: "DONE" }, dueDate: { gte: expect.any(Date), lte: expect.any(Date) } });
    expect(upcoming.where.dueDate.lte.getTime() - upcoming.where.dueDate.gte.getTime()).toBeGreaterThanOrEqual(7 * 24 * 60 * 60 * 1000 - 1000);
    expect(upcoming.where.dueDate.gte.getTime()).toBeGreaterThanOrEqual(before);
    expect(upcoming.orderBy).toEqual({ dueDate: "asc" });
    expect(upcoming.take).toBe(5);
  });

  it("returns zeroed metrics and empty activity for an empty organization", async () => {
    const prisma = makePrisma();
    prisma.project.groupBy.mockResolvedValue([]);
    prisma.task.groupBy.mockResolvedValue([]);
    prisma.task.count.mockResolvedValue(0);
    prisma.task.findMany.mockResolvedValue([]);
    prisma.activity.findMany.mockResolvedValue([]);
    const { DashboardService } = await import("../../src/modules/organizations/dashboard.service.js");
    const result = await new DashboardService(prisma as never).getForMembership(membership("ADMIN") as never);
    expect(result).toEqual({
      projects: { total: 0, byStatus: { ACTIVE: 0, COMPLETED: 0, ARCHIVED: 0 } },
      tasks: { total: 0, byStatus: { TODO: 0, IN_PROGRESS: 0, IN_REVIEW: 0, DONE: 0 }, assignedToMe: 0, overdue: 0, upcomingCount: 0, upcoming: [] },
      activity: [],
      workload: [],
    });
  });

  it("filters task metrics, assignments, upcoming tasks, and workload by inclusive UTC due-date days", async () => {
    const prisma = makePrisma();
    const { DashboardService } = await import("../../src/modules/organizations/dashboard.service.js");
    await new DashboardService(prisma as never).getForMembership(membership("ADMIN") as never, { from: "2026-12-01", to: "2026-12-10" });
    const expectedRange = { gte: new Date("2026-12-01T00:00:00.000Z"), lt: new Date("2026-12-11T00:00:00.000Z") };
    expect(prisma.task.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ dueDate: expectedRange }) }));
    expect(prisma.task.count).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ dueDate: expectedRange }) }));
    expect(prisma.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ dueDate: expect.objectContaining({ gte: expect.any(Date), lt: expectedRange.lt }) }) }));
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({
      select: expect.objectContaining({ projectMemberships: expect.objectContaining({ select: expect.objectContaining({ assignments: expect.objectContaining({ where: { task: { is: { project: { is: { organizationId } }, dueDate: expectedRange } } } }) }) }) }),
    }));
  });

  it("returns real per-member assignment and task status counts without exposing other employee workload", async () => {
    const prisma = makePrisma();
    prisma.membership.findMany.mockResolvedValue([{
      id: "membership-current", role: "EMPLOYEE", user: { name: "Casey" },
      projectMemberships: [{ assignments: [
        { task: { id: "task-progress", status: "IN_PROGRESS", dueDate: new Date(Date.now() + 86400000) } },
        { task: { id: "task-done", status: "DONE", dueDate: new Date(Date.now() - 86400000) } },
        { task: { id: "task-overdue", status: "TODO", dueDate: new Date(Date.now() - 86400000) } },
      ] }],
    }] as never);
    const { DashboardService } = await import("../../src/modules/organizations/dashboard.service.js");
    const result = await new DashboardService(prisma as never).getForMembership(membership("EMPLOYEE") as never);
    expect(result.workload).toEqual([{ membershipId: "membership-current", memberName: "Casey", role: "EMPLOYEE", assignedTasks: 3, inProgressTasks: 1, overdueTasks: 1, completedTasks: 1 }]);
    expect(prisma.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId, id: "membership-current" } }));
  });

  it("validates dashboard date ranges and rejects malformed or reversed dates", async () => {
    const { dashboardQuerySchema } = await import("../../src/modules/organizations/dashboard.schemas.js");
    expect(dashboardQuerySchema.safeParse({ from: "2026-12-01", to: "2026-12-10" }).success).toBe(true);
    expect(dashboardQuerySchema.safeParse({ from: "2026-02-30" }).success).toBe(false);
    expect(dashboardQuerySchema.safeParse({ from: "2026-12-10", to: "2026-12-01" }).success).toBe(false);
  });
});
