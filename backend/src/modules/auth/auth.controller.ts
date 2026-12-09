import type { RequestHandler } from "express";
import type { PrismaClient } from "../../generated/prisma/client.js";
import { AppError } from "../../middleware/error.middleware.js";
import { env } from "../../config/env.js";
import { SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS } from "../../middleware/session.middleware.js";
import { createCsrfToken } from "../../middleware/csrf.middleware.js";
import { changePasswordSchema, loginSchema, registerSchema, updateProfileSchema } from "./auth.schemas.js";
import { AuthService } from "./auth.service.js";

export function createAuthController(prisma: PrismaClient) {
  const service = new AuthService(prisma);

  const register: RequestHandler = async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Registration details are invalid.");
    const user = await service.register(parsed.data);
    res.status(201).json({ status: "success", message: "Account created.", data: { user } });
  };

  const login: RequestHandler = async (req, res, next) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Login details are invalid.");
    const identity = await service.login(parsed.data);
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = identity.id;
      req.session.csrfToken = createCsrfToken();
      const csrfToken = req.session.csrfToken;
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.status(200).json({ status: "success", data: { user: identity, csrfToken } });
      });
    });
  };

  const logout: RequestHandler = (req, res, next) => {
    if (!req.session) {
      res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS);
      res.status(200).json({ status: "success", message: "Logged out." });
      return;
    }
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS);
      res.status(200).json({ status: "success", message: "Logged out." });
    });
  };

  const me: RequestHandler = async (req, res, next) => {
    try {
      const user = await service.currentUser(req.session.userId!);
      res.status(200).json({ status: "success", data: { user } });
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 401) {
        req.session.destroy((destroyError) => {
          if (destroyError) return next(destroyError);
          next(error);
        });
        return;
      }
      next(error);
    }
  };

  const updateMe: RequestHandler = async (req, res) => {
    const userId = req.session.userId;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Profile name must be between 1 and 100 characters.");
    const user = await service.updateProfile(userId, parsed.data.name);
    res.status(200).json({ status: "success", data: { user } });
  };

  const changePassword: RequestHandler = async (req, res, next) => {
    const userId = req.session.userId;
    if (!userId) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required.");
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Password must contain 8–128 characters and current password is required.");
    await service.changePassword(userId, parsed.data.currentPassword, parsed.data.newPassword);
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = userId;
      req.session.csrfToken = createCsrfToken();
      const csrfToken = req.session.csrfToken;
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.status(200).json({ status: "success", message: "Password changed. Other sessions were signed out.", data: { csrfToken } });
      });
    });
  };

  return { register, login, logout, me, updateMe, changePassword };
}
