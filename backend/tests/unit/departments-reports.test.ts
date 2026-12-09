import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const testDatabaseUrl = "postgresql://unit:dummy@localhost:5432/orbitly_test";
beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("TEST_DATABASE_URL", testDatabaseUrl);
  vi.stubEnv("SESSION_SECRET", "unit-test-session-secret-with-32-bytes-minimum");
  vi.stubEnv("CORS_ORIGINS", "http://localhost:5173");
  vi.stubEnv("DOTENV_CONFIG_PATH", "C:/orbitly-test-only/no-env-file");
  vi.resetModules();
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

const orgId = "11111111-1111-4111-8111-111111111111";
const actor = { id: "admin-membership", userId: "user-1", organizationId: orgId, role: "ADMIN", organization: { id: orgId, name: "Northwind" } };
const txBase = () => ({
  membership: {
    findUnique: vi.fn().mockResolvedValue({ id: actor.id, role: "ADMIN" }),
    findFirst: vi.fn().mockResolvedValue({ id: "target-membership", organizationId: orgId, departmentId: null }),
    update: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  },
  department: {
    create: vi.fn().mockResolvedValue({ id: "dept-1", name: "Engineering", organizationId: orgId, createdAt: new Date(), updatedAt: new Date() }),
    findFirst: vi.fn().mockResolvedValue({ id: "dept-1", name: "Engineering" }),
    update: vi.fn().mockResolvedValue({ id: "dept-1", name: "Platform", organizationId: orgId, createdAt: new Date(), updatedAt: new Date() }),
    delete: vi.fn().mockResolvedValue({}),
  },
  activity: { create: vi.fn().mockResolvedValue({ id: "activity-1" }) },
});

describe("department organization scoping and mutation safety", () => {
  it("lists only the authorized organization's departments", async () => {
    const db = { department: { findMany: vi.fn().mockResolvedValue([{ id: "dept-1", name: "Engineering", organizationId: orgId, _count: { memberships: 3 } }]) } };
    const { DepartmentService } = await import("../../src/modules/departments/department.service.js");
    const result = await new DepartmentService(db as never).list(actor as never);
    expect(db.department.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: orgId } }));
    expect(result).toMatchObject([{ id: "dept-1", memberCount: 3 }]);
  });

  it("creates a department and its activity atomically using trusted actor context", async () => {
    const tx = txBase();
    const db = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) };
    const { DepartmentService } = await import("../../src/modules/departments/department.service.js");
    await new DepartmentService(db as never).create(actor as never, { name: "Engineering" });
    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(tx.department.create).toHaveBeenCalledWith(expect.objectContaining({ data: { name: "Engineering", organizationId: orgId } }));
    expect(tx.activity.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      action: "DEPARTMENT_CREATED", organizationId: orgId, actorUserId: actor.userId, actorMembershipId: actor.id,
    }) }));
  });

  it("does not write activity when creation fails", async () => {
    const tx = txBase();
    tx.department.create.mockRejectedValue(new Error("insert failed"));
    const db = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) };
    const { DepartmentService } = await import("../../src/modules/departments/department.service.js");
    await expect(new DepartmentService(db as never).create(actor as never, { name: "Engineering" })).rejects.toThrow("insert failed");
    expect(tx.activity.create).not.toHaveBeenCalled();
  });

  it("updates and deletes departments and assigns/removes same-organization members", async () => {
    const tx = txBase();
    const db = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) };
    const { DepartmentService } = await import("../../src/modules/departments/department.service.js");
    const service = new DepartmentService(db as never);
    await service.update(actor as never, "dept-1", { name: "Platform" });
    expect(tx.department.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "dept-1" }, data: { name: "Platform" } }));
    await service.addMember(actor as never, "dept-1", "target-membership");
    expect(tx.membership.update).toHaveBeenCalledWith({ where: { id: "target-membership" }, data: { departmentId: "dept-1" } });
    await service.removeMember(actor as never, "dept-1", "target-membership");
    expect(tx.membership.updateMany).toHaveBeenCalledWith({ where: { id: "target-membership", organizationId: orgId, departmentId: "dept-1" }, data: { departmentId: null } });
    await service.remove(actor as never, "dept-1");
    expect(tx.department.delete).toHaveBeenCalledWith({ where: { id: "dept-1" } });
    expect(tx.activity.create).toHaveBeenCalledTimes(4);
    expect(tx.activity.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "DEPARTMENT_DELETED", organizationId: orgId }) }));
  });

  it("rechecks admin authority and rejects a foreign-organization membership", async () => {
    const tx = txBase();
    tx.membership.findUnique.mockResolvedValue({ id: actor.id, role: "EMPLOYEE" });
    const db = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) };
    const { DepartmentService } = await import("../../src/modules/departments/department.service.js");
    await expect(new DepartmentService(db as never).create(actor as never, { name: "Engineering" })).rejects.toMatchObject({ statusCode: 403 });
    expect(tx.department.create).not.toHaveBeenCalled();

    tx.membership.findUnique.mockResolvedValue({ id: actor.id, role: "ADMIN" });
    tx.membership.findFirst.mockResolvedValue(null);
    await expect(new DepartmentService(db as never).addMember(actor as never, "dept-1", "foreign-member")).rejects.toMatchObject({ statusCode: 404 });
    expect(tx.activity.create).not.toHaveBeenCalled();
  });
});

const baseMembership = (role: "ADMIN" | "TEAM_LEAD" | "EMPLOYEE") => ({ ...actor, role, id: role === "EMPLOYEE" ? "employee-membership" : actor.id });

function reportDb() {
  return {
    project: { findMany: vi.fn().mockResolvedValue([{ id: "project-a", name: "Alpha", status: "ACTIVE" }]) },
    task: {
      groupBy: vi.fn().mockResolvedValue([
        { projectId: "project-a", status: "TODO", _count: { _all: 2 } },
        { projectId: "project-a", status: "IN_PROGRESS", _count: { _all: 1 } },
        { projectId: "project-a", status: "IN_REVIEW", _count: { _all: 1 } },
        { projectId: "project-a", status: "DONE", _count: { _all: 2 } },
      ]),
      count: vi.fn().mockResolvedValue(1),
    },
    membership: { findMany: vi.fn().mockResolvedValue([{ id: "employee-membership", role: "EMPLOYEE", user: { name: "Sam" }, department: { name: "Ops" } }]) },
    projectMember: { findMany: vi.fn().mockResolvedValue([{ membershipId: "employee-membership", assignments: [{ task: { id: "task-1", status: "TODO", dueDate: new Date(Date.now() - 86400000) } }] }]) },
  };
}

describe("organization reports visibility and calculations", () => {
  it.each(["ADMIN", "TEAM_LEAD"] as const)("scopes manager %s reports to their organization", async (role) => {
    const db = reportDb();
    const { ReportsService } = await import("../../src/modules/organizations/reports.service.js");
    const result = await new ReportsService(db as never).getForMembership(baseMembership(role) as never);
    expect(db.project.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: orgId } }));
    expect(db.task.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { projectId: { in: ["project-a"] } } }));
    expect(result.projects).toMatchObject({ total: 1, byStatus: { ACTIVE: 1, COMPLETED: 0, ARCHIVED: 0 } });
    expect(result.tasks).toMatchObject({ total: 6, byStatus: { TODO: 2, IN_PROGRESS: 1, IN_REVIEW: 1, DONE: 2 }, overdue: 1 });
  });

  it("limits employee projects, tasks, membership workload, and assignment queries to their own membership", async () => {
    const db = reportDb();
    const { ReportsService } = await import("../../src/modules/organizations/reports.service.js");
    const result = await new ReportsService(db as never).getForMembership(baseMembership("EMPLOYEE") as never);
    expect(db.project.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: orgId, members: { some: { membershipId: "employee-membership" } } } }));
    const groupedTaskQuery = db.task.groupBy.mock.calls[0]![0];
    expect(groupedTaskQuery.where).toMatchObject({ assignments: { some: { projectMember: { membershipId: "employee-membership", projectId: { in: ["project-a"] } } } } });
    expect(db.membership.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: orgId, id: "employee-membership" } }));
    expect(db.projectMember.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ membership: { is: { organizationId: orgId, id: "employee-membership" } } }) }));
    expect(result.workload).toHaveLength(1);
    expect(result.workload[0]?.overdueTasks).toBe(1);
  });

  it("returns an empty organization report without inventing completion-period data", async () => {
    const db = reportDb();
    db.project.findMany.mockResolvedValue([]);
    db.task.groupBy.mockResolvedValue([]);
    db.task.count.mockResolvedValue(0);
    db.membership.findMany.mockResolvedValue([]);
    const { ReportsService } = await import("../../src/modules/organizations/reports.service.js");
    const result = await new ReportsService(db as never).getForMembership(baseMembership("ADMIN") as never);
    expect(result.projects.total).toBe(0);
    expect(result.tasks.total).toBe(0);
    expect(result.tasks.completedWithinPeriod).toBeNull();
    expect(result.workload).toEqual([]);
    expect(db.projectMember.findMany).not.toHaveBeenCalled();
  });
});
