# Orbitly — User Flows

**Version:** 1.0  
**Status:** Draft

## 1. Purpose

This document describes how Organization Admins, Team Leads, and Employees interact with Orbitly to complete their main tasks.

## 2. Admin Workflow

**Goal:** Manage the organization workspace.

1. Admin logs in.
2. Opens the Admin Dashboard.
3. Views organization members and statistics.
4. Opens Organization & Members.
5. Invites new members by entering their email and selecting a workspace role.
6. Creates or manages departments.
7. Assigns or updates member roles.
8. Manages workspace settings.

**Expected Result:** The organization workspace and its members are managed successfully.

## 3. Team Lead Workflow

**Goal:** Manage projects and assign work to employees.

1. Team Lead logs in.
2. Opens the Team Lead Dashboard.
3. Creates a project if project-creation permission is available, or opens an existing permitted project.
4. Adds eligible members to the project.
5. Opens the Task Board.
6. Creates a task with a title, description, priority, and deadline.
7. Assigns one or multiple employees to the task.
8. Tracks task progress and reviews blockers.
9. Views project activity and team workload.

**Expected Result:** Project work is organized and assigned to the appropriate employees.

## 4. Employee Workflow

**Goal:** Complete assigned work and communicate progress.

1. Employee logs in.
2. Opens the Employee Dashboard.
3. Views assigned tasks and upcoming deadlines.
4. Opens an assigned task.
5. Updates permitted task fields and status.
6. Adds comments when necessary.
7. Reports blockers when work cannot progress.
8. Completes the task.

**Expected Result:** The employee's progress is saved and visible to authorized Team Leads.

## 5. Main Task Lifecycle

A task follows this workflow:

1. Team Lead creates a task.
2. Team Lead assigns one or multiple employees.
3. Employee starts working on the task.
4. Employee updates its status.
5. If blocked, the employee reports the blocker.
6. Team Lead reviews progress.
7. Task moves to In Review when ready.
8. Task is marked Done when completed.

**Task statuses:**
- To Do
- In Progress
- In Review
- Done

**Important:** Blocked is a separate condition, not a task status.

## 6. Invitation Workflow

1. Admin sends an invitation.
2. Invitation is marked Pending.
3. Employee receives and accepts the invitation.
4. System validates the invitation.
5. Employee joins the organization with the assigned workspace role.
6. Project access is granted separately when required.

**Expected Result:** The invited user becomes an active organization member.

## 7. Important Rules

- Users must be authenticated.
- Users can access only authorized organization and project data.
- Team Leads manage only permitted projects.
- Employees see assigned tasks and authorized projects.
- Admins manage workspace information but do not automatically access all project tasks.
- All important changes must be saved in the database.