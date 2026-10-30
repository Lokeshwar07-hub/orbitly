# Orbitly — Permissions Matrix

**Version:** 1.0  
**Status:** Draft

## 1. Purpose

This document defines which actions each Orbitly role can perform. Permissions are enforced by the backend to prevent unauthorized access.

## 2. Role-Based Permissions

| Action | Organization Admin | Team Lead | Employee |
|---|---|---|---|
| View dashboard | Yes | Yes | Yes |
| Manage members | Yes | No | No |
| Send invitations | Yes | No | No |
| Manage departments | Yes | No | No |
| Manage workspace roles | Yes | No | No |
| Create projects | No by default | If permitted | No |
| Edit projects | If authorized | If permitted | No |
| View projects | If authorized | Permitted projects | Authorized projects |
| Create tasks | If authorized | Permitted projects | No |
| Assign tasks | If authorized | Permitted projects | No |
| Update tasks | If authorized | Permitted projects | Assigned tasks, permitted fields |
| Change task status | If authorized | Yes | If permitted |
| Add comments | If task access | If task access | If task access |
| Report blockers | If task access | If task access | If task access |
| Manage workspace settings | Yes | No | No |

## 3. Important Permission Rules

1. Every user must belong to an organization to access its workspace.
2. Admin access to the organization does not automatically provide access to every project's tasks.
3. Team Leads can create projects only when explicitly granted permission.
4. A Team Lead who creates a project automatically receives access to it.
5. Project access must be granted separately to other members.
6. Tasks can have multiple assignees.
7. Only eligible project members can be assigned to tasks.
8. Employees can update only the task fields permitted by the system.
9. Each member can belong to only one department at a time.
10. Users cannot grant themselves additional permissions.
11. The organization must always have at least one active Admin.

## 4. Access Control

- Authentication is required for protected actions.
- The backend checks the user's role and permissions before performing an action.
- Users cannot access data belonging to another organization.
- Project and task access must be verified before displaying or modifying data.
- Hiding buttons in the frontend is not sufficient security.

## 5. Final Permission Decisions

- Project creation: Team Leads when permitted.
- Department membership: One department per member.
- Task assignments: Multiple assignees per task.
- Admin project access: Requires separate authorization.