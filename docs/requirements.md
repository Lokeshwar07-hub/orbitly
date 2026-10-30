# Orbitly — Requirements Document

**Version:** 1.0  
**Status:** Draft

## 1. Project Overview

Orbitly is a team and project management platform that helps organizations manage employees, assign tasks, track progress, and coordinate work.

Each organization has its own workspace with role-based access.

## 2. User Roles

### Organization Admin
- Manage organization members and invitations.
- Create and manage departments.
- Assign and update workspace roles.
- Manage workspace settings.
- Does not automatically get access to every project's tasks.

### Team Lead
- Manage permitted projects.
- Create projects when explicitly permitted.
- Create and assign tasks to multiple employees.
- Track task progress and deadlines.
- Review blockers and coordinate team workload.
- Access only authorized projects.

### Employee
- View assigned tasks and authorized projects.
- Update permitted task fields and status.
- Add comments and report blockers.
- Track deadlines and personal progress.

## 3. Functional Requirements

### Authentication
- User registration, login, and logout.
- Password reset.
- Secure access to protected pages and APIs.

### Organization Management
- View and manage members.
- Invite, resend, and revoke invitations.
- Manage departments and workspace roles.
- Each member can belong to only one department at a time.
- View member and invitation status.

### Project Management
- Team Leads can create projects when explicitly permitted.
- The creator receives access to the project.
- Authorized users can edit project information.
- Users can view only projects they are permitted to access.
- Track project progress.
- Project access is separate from workspace roles.

### Task Management
- Create and edit tasks in permitted projects.
- Assign one task to multiple eligible project members.
- Edit task title, description, priority, and deadlines when authorized.
- Display tasks in a Kanban board.
- Support To Do, In Progress, In Review, and Done.
- Treat Blocked as a separate task condition.
- Display overdue tasks.
- Add comments and track task activity.

### Dashboards
- **Admin:** Members, departments, invitations, and authorized project summaries.
- **Team Lead:** Project progress, team tasks, deadlines, and blockers.
- **Employee:** Assigned tasks, upcoming deadlines, overdue work, and personal progress.

## 4. Shared and Role-Specific Screens

| Screen | Access |
|---|---|
| Login / Authentication | All users |
| Dashboard | All users (role-specific data) |
| Project Details | Authorized users |
| Task Board | Authorized users |
| Task Details | Authorized users |
| Create Task | Authorized Team Leads |
| Create Project | Team Leads with permission |
| Organization & Members | Admin |
| Department Management | Admin |
| Workspace Settings | Admin |

Shared screens may display different information and actions depending on the user's permissions.

## 5. Permission Rules

- Users can access only their organization's data.
- Project access must be granted separately.
- Admin privileges do not automatically grant project access.
- Team Leads can create projects only when explicitly permitted.
- A Team Lead who creates a project receives access to it.
- Team Leads can manage only permitted projects.
- Tasks can have multiple assignees, who must be eligible project members.
- Employees can update only permitted task fields.
- Each member belongs to one department at a time.
- Permissions must be checked by the backend, not just hidden in the frontend.

## 6. Nonfunctional Requirements

- Secure authentication and password storage.
- Organization and project data isolation.
- Input validation and error handling.
- Responsive and user-friendly interface.
- Reliable database operations.
- Testing of important features and permissions.

## 7. Main User Stories

**Admin:** As an Admin, I want to invite employees and manage workspace roles so that I can organize my company.

**Team Lead:** As a Team Lead, I want to create projects when permitted and assign tasks to multiple employees so that I can coordinate team work.

**Employee:** As an Employee, I want to view and update my assigned tasks so that my progress is visible to my Team Lead.

## 8. Finalized Product Decisions

- Project creation: Team Leads when explicitly permitted.
- Department membership: One department per member.
- Task assignments: Multiple assignees per task.