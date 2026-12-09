import { randomBytes, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import { AppError } from "./error.middleware.js";

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const csrfError = () => new AppError(403, "CSRF_INVALID", "The request could not be verified.");

export function createCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

function isAllowedReferer(value: string): boolean {
  try {
    return env.CORS_ORIGINS.includes(new URL(value).origin);
  } catch {
    return false;
  }
}

function hasAllowedRequestOrigin(req: Parameters<RequestHandler>[0]): boolean {
  const origin = req.get("origin");
  if (origin !== undefined) return origin !== "null" && env.CORS_ORIGINS.includes(origin);

  const referer = req.get("referer");
  if (referer === undefined) return false;
  return isAllowedReferer(referer);
}

function tokensMatch(expected: unknown, supplied: unknown): boolean {
  if (typeof expected !== "string" || typeof supplied !== "string") return false;
  if (!/^[A-Za-z0-9_-]{43}$/.test(expected) || !/^[A-Za-z0-9_-]{43}$/.test(supplied)) return false;

  const expectedBytes = Buffer.from(expected, "base64url");
  const suppliedBytes = Buffer.from(supplied, "base64url");
  if (
    expectedBytes.length !== 32 || suppliedBytes.length !== 32 ||
    expectedBytes.toString("base64url") !== expected || suppliedBytes.toString("base64url") !== supplied ||
    expectedBytes.length !== suppliedBytes.length
  ) return false;

  return timingSafeEqual(expectedBytes, suppliedBytes);
}

export const csrfTokenHandler: RequestHandler = (req, res, next) => {
  req.session.csrfToken ??= createCsrfToken();
  const token = req.session.csrfToken;
  req.session.save((error) => {
    if (error) {
      next(error);
      return;
    }
    res.status(200).json({ status: "success", data: { csrfToken: token } });
  });
};

export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (!unsafeMethods.has(req.method)) {
    next();
    return;
  }

  if (!hasAllowedRequestOrigin(req) || !tokensMatch(req.session.csrfToken, req.get("x-csrf-token"))) {
    next(csrfError());
    return;
  }
  next();
};
