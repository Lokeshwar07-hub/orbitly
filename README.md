# Orbitly 🚀
### Your Team's Work. Finally, In Orbit.

Orbitly is a full-stack organization and team productivity platform that brings projects, tasks, departments, and team workflows into one connected workspace.

Built to simplify team coordination, manage project progress, and provide role-specific visibility into organizational work, Orbitly combines secure authentication, structured task management, and analytics in a modern workspace.

**Live Demo:** [Orbitly](https://frontend-snowy-three-9hf2nr6lbp.vercel.app/)

---

## 📸 Screenshots

### Dashboard

A centralized overview of workspace activity, tasks, project progress, deadlines, and team workload.

![Orbitly Dashboard]<img width="2828" height="1462" alt="image" src="https://github.com/user-attachments/assets/634fb376-0c73-4f0c-9091-100760759b21" />


### Reports & Analytics

Track project progress, task completion, overdue work, task status distribution, and team workload.

![Orbitly Reports]<img width="2822" height="1452" alt="image" src="https://github.com/user-attachments/assets/8c191396-6b11-425e-8a34-13e63b845ec9" />

Projects

Manage projects within an organization, track their status, and organize work around deadlines and objectives.

![Orbitly Projects]<img width="2432" height="726" alt="image" src="https://github.com/user-attachments/assets/6625ad30-c803-4ea2-bf45-d0c33c4d643c" />


---

## ✨ Features

### Organization & Workspace Management
- Create and manage organizations.
- Switch between organizational workspaces.
- Role-based access for Admins, Team Leads, and Employees.
- Manage team memberships and invitations.
- Organize members into departments.

### Project Management
- Create, update, and manage projects.
- Archive and restore projects.
- Assign project members.
- Track project activity and progress.
- Manage project visibility based on organizational permissions.

### Task Management
- Create, update, and assign tasks.
- Track task status through a structured workflow.
- Manage deadlines and priorities.
- View tasks assigned to individual users.
- Support task blocking and workflow restrictions.
- Track task activity and status changes.

### Dashboard & Analytics
- Workspace task overview.
- Open, due, overdue, and completed task metrics.
- Project progress summaries.
- Upcoming deadlines.
- Recent activity tracking.
- Team workload reports.
- Task status distribution.

### Authentication & Security
- Secure user registration and login.
- Argon2id password hashing.
- Server-side session management.
- HttpOnly session cookies.
- CSRF protection.
- Role-based access control (RBAC).
- Organization-level data isolation.
- Request validation using Zod.
- Rate limiting and security headers.
- Session invalidation after password changes.

### AI Integration
AI-powered capabilities are currently being integrated into Orbitly to make project and task workflows smarter and more productive.

---

## 🛠️ Tech Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- React Router

### Backend
- Node.js
- Express 5
- TypeScript
- REST API

### Database & ORM
- PostgreSQL
- Prisma ORM 7

### Authentication & Security
- Argon2id
- Server-side sessions
- PostgreSQL session storage
- Zod validation
- Helmet
- CORS
- Rate limiting
- CSRF protection

### Testing
- Vitest
- Supertest

### Deployment
- Vercel — Frontend
- Render — Backend
- Neon — PostgreSQL Database

---

## 🏗️ Architecture

Orbitly follows a modular client-server architecture.

```text
                 ┌──────────────────────┐
                 │    React Frontend    │
                 │   TypeScript + Vite  │
                 └──────────┬───────────┘
                            │
                       REST API
                            │
                 ┌──────────▼───────────┐
                 │   Express Backend   │
                 │  TypeScript + Node  │
                 ├──────────────────────┤
                 │ Authentication      │
                 │ Session Management  │
                 │ RBAC & Validation  │
                 │ Business Logic      │
                 │ API Routes          │
                 └──────────┬───────────┘
                            │
                       Prisma ORM
                            │
                 ┌──────────▼───────────┐
                 │ PostgreSQL Database │
                 │    Neon Cloud       │
                 └──────────────────────┘
```

---

## 🔐 Security Design

Security and tenant isolation are core parts of Orbitly's backend architecture.

- Authentication is handled through server-side sessions.
- Passwords are hashed using Argon2id.
- Authorization is enforced on the server.
- Users can only access resources permitted by their organizational membership and role.
- Request payloads are validated using Zod.
- CSRF protection is applied to session-based requests.
- Production cookies use secure configuration.
- API requests are protected with rate limits and security headers.

---

## 🚀 Getting Started

### Prerequisites

- Node.js
- npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/Lokeshwar07-hub/orbitly.git
cd orbitly
```

### 2. Setup Backend

```bash
cd backend
npm install
```

Create a `.env` file inside the backend directory.

```env
NODE_ENV=development
PORT=5000

DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/orbitly"

SESSION_SECRET="your-secure-session-secret"

CORS_ORIGINS="http://localhost:5173"
TRUST_PROXY_HOPS=0
```

Use your own local PostgreSQL credentials. Never commit your actual `.env` file.

### 3. Setup Database

Generate the Prisma Client:

```bash
npm run prisma:generate
```

Apply database migrations:

```bash
npm run db:migrate:dev
```

### 4. Start Backend

```bash
npm run dev
```

### 5. Setup Frontend

Open another terminal:

```bash
cd frontend
npm install
```

Create a frontend `.env` file:

```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed by Vite, usually:

```text
http://localhost:5173
```

---

## 🧪 Testing

Backend tests are written using Vitest and Supertest.

Run tests from the backend directory:

```bash
npm test
```

For TypeScript checks:

```bash
npm run typecheck
```

---

## 🌐 Deployment

Orbitly is deployed using the following services:

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Neon PostgreSQL |

### Live Application

[Open Orbitly](https://frontend-snowy-three-9hf2nr6lbp.vercel.app/)

---

## 👨‍💻 Creator

### Lokeshwar Sikarwar

Full-Stack Developer | Computer Science Student

I'm passionate about software engineering, full-stack development, backend architecture, and building practical applications. I enjoy turning ideas into functional products while solving real-world problems through code.

Orbitly is a hands-on project through which I developed experience in designing and building a full-stack organization and task management platform.

- **Portfolio:** [lokeshwar-portfolio-eight.vercel.app](https://lokeshwar-portfolio-eight.vercel.app/)
- **LinkedIn:** [Lokeshwar Sikarwar](https://www.linkedin.com/in/lokeshwar-sikarwar-a3084327a/)
- **GitHub:** [Lokeshwar07-hub](https://github.com/Lokeshwar07-hub)
- **Email:** [lokeshwarwork007@gmail.com](mailto:lokeshwarwork007@gmail.com)

---

## 📌 Project Status

Orbitly is an actively developed full-stack project.

Current development includes improving workflows, refining the application experience, and integrating AI-powered functionality.

---

## 📄 License

Add a license file to the repository if you intend to distribute Orbitly as an open-source project.

---

**Built with 💙 by Lokeshwar Sikarwar**
