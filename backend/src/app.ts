import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { notFound } from "./middleware/not-found.middleware.js";
import { requestLogger } from "./middleware/request-logger.middleware.js";
import { createSessionMiddleware } from "./middleware/session.middleware.js";
import { csrfProtection } from "./middleware/csrf.middleware.js";
import { healthRouter } from "./routes/health.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { createOrganizationRouter } from "./modules/organizations/organization.routes.js";
import { prisma } from "./lib/prisma.js";
import { createProjectRouter } from "./modules/projects/project.routes.js";
import { createMyTasksRouter, createTaskRouter } from "./modules/tasks/task.routes.js";
import { createInvitationAcceptanceRouter, createOrganizationInvitationRouter } from "./modules/organizations/invitation.routes.js";
import { createDepartmentRouter } from "./modules/departments/department.routes.js";
import { createReportsRouter } from "./modules/organizations/reports.routes.js";

export const app = express();

app.disable("x-powered-by");
if (env.TRUST_PROXY_HOPS > 0) {
  app.set("trust proxy", env.TRUST_PROXY_HOPS);
}
app.use(helmet());
app.use(
  cors({
    credentials: true,
    exposedHeaders: ["Retry-After"],
    origin(origin, callback) {
      if (!origin || env.CORS_ORIGINS.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  }),
);
app.use(requestLogger);
app.use(express.json({ limit: "1mb" }));
app.use(createSessionMiddleware());
app.use("/api/v1", csrfProtection);

app.use("/api", healthRouter);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/invitations", createInvitationAcceptanceRouter(prisma));
app.use("/api/v1/organizations", createOrganizationInvitationRouter(prisma));
app.use("/api/v1/organizations", createOrganizationRouter(prisma));
app.use("/api/v1/organizations", createProjectRouter(prisma));
app.use("/api/v1/organizations", createTaskRouter(prisma));
app.use("/api/v1/organizations", createDepartmentRouter(prisma));
app.use("/api/v1/organizations", createReportsRouter(prisma));
app.use("/api/v1/tasks", createMyTasksRouter(prisma));

app.use(notFound);
app.use(errorHandler);
