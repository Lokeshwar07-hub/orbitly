# Orbitly — MVP Scope

**Version:** 1.0  
**Status:** Draft

## 1. MVP Objective

Build a functional project and task management platform where Admins manage organizations, Team Leads manage permitted projects and assign work, and Employees track and update their assigned tasks.

The first version will focus on core functionality, security, and a reliable user experience.

## 2. Features Included

### Authentication
- Registration and login.
- Logout and password reset.
- Protected routes and APIs.

### Organization Management
- Member directory.
- Invite and manage members.
- Department management.
- One department per member.
- Workspace role management.

### Project Management
- Team Leads can create projects when permitted.
- Project details and editing.
- Project access management.
- Project progress tracking.
- Project creator receives access automatically.

### Task Management
- Create and edit tasks.
- Assign multiple employees to one task.
- Kanban task board.
- Task details page.
- Priority and deadlines.
- Task status management.
- Blocker reporting and comments.

### Dashboards
- Admin Dashboard.
- Team Lead Dashboard.
- Employee Dashboard.
- Dynamic task and project statistics.

### Basic User Experience
- Search and filters.
- Loading and empty states.
- Form validation.
- Success and error messages.
- Responsive interface.

## 3. Features Excluded from MVP

These features will be considered for future versions:

- Real-time updates using Socket.IO.
- Redis caching.
- AI project assistant.
- GitHub integration.
- Advanced analytics and reports.
- Recurring tasks and complex dependencies.
- Gantt charts and time tracking.
- Billing and subscription management.

## 4. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| API | REST API |
| Version Control | Git and GitHub |

**Architecture:** Modular monolith for the initial version. Socket.IO and Redis may be added later.

## 5. Main User Workflows

**Admin Workflow**
1. Login to the workspace.
2. Manage members and departments.
3. Invite employees.
4. Assign workspace roles.

**Team Lead Workflow**
1. Login and view dashboard.
2. Create a project if permitted, or open an existing permitted project.
3. Create tasks and assign multiple employees.
4. Track progress and blockers.

**Employee Workflow**
1. Login and view personal dashboard.
2. View assigned tasks.
3. Update permitted task fields and status.
4. Add comments or report blockers.

## 6. Development Phases

| Phase | Main Work |
|---|---|
| 1. Foundation | Project setup, database, authentication |
| 2. Organization | Members, invitations, departments, roles |
| 3. Core Features | Projects, tasks, multiple assignments |
| 4. Dashboards | Admin, Team Lead, Employee dashboards |
| 5. Finalization | Testing, security, and deployment |

## 7. MVP Completion Criteria

The MVP will be considered complete when:

- All three roles can perform their core workflows.
- Authorized Team Leads can create projects.
- Tasks can be assigned to multiple employees.
- Each member has one department.
- Dashboards display accurate information.
- Permissions are enforced by the backend.
- Organization data is properly isolated.
- Main features pass testing.
- The application is deployed and usable.

## 8. Future Improvements

After completing the MVP, Orbitly may include real-time notifications, GitHub integration, AI-powered summaries, advanced analytics, task dependencies, and workload monitoring.