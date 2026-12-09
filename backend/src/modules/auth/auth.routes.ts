import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { createAuthController } from "./auth.controller.js";
import { requireAuth } from "./auth.middleware.js";
import { csrfTokenHandler } from "../../middleware/csrf.middleware.js";
import { loginRateLimiter, registrationRateLimiter } from "../../middleware/auth-rate-limit.middleware.js";

export const authRouter = Router();
const controller = createAuthController(prisma);

authRouter.get("/csrf", csrfTokenHandler);
authRouter.post("/register", registrationRateLimiter, controller.register);
authRouter.post("/login", loginRateLimiter, controller.login);
authRouter.post("/logout", controller.logout);
authRouter.get("/me", requireAuth, controller.me);
authRouter.patch("/me", requireAuth, controller.updateMe);
authRouter.patch("/me/password", requireAuth, controller.changePassword);
