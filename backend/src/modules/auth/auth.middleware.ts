import type { RequestHandler } from "express";
import { AppError } from "../../middleware/error.middleware.js";

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.session.userId) {
    next(new AppError(401, "UNAUTHENTICATED", "Authentication is required."));
    return;
  }
  next();
};
