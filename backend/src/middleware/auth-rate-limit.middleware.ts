import { rateLimit, type RateLimitRequestHandler } from "express-rate-limit";
import type { Request } from "express";

export const LOGIN_RATE_LIMIT = Object.freeze({ limit: 10, windowMs: 15 * 60 * 1000 });
export const REGISTRATION_RATE_LIMIT = Object.freeze({ limit: 5, windowMs: 60 * 60 * 1000 });

// The default process-memory store is for a single instance. Multi-instance deployments need a
// shared store and a correctly scoped Express trust-proxy setting before IP limits are reliable.
type RateLimitSettings = { limit: number; windowMs: number };

export function createAuthRateLimiter(settings: RateLimitSettings): RateLimitRequestHandler {
  return rateLimit({
    ...settings,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      const rateInfo = (req as Request & { rateLimit?: { resetTime?: Date } }).rateLimit;
      const secondsUntilReset = rateInfo?.resetTime
        ? Math.max(1, Math.ceil((rateInfo.resetTime.getTime() - Date.now()) / 1000))
        : Math.ceil(settings.windowMs / 1000);
      res.setHeader("Retry-After", String(secondsUntilReset));
      res.status(429).json({
        status: "error",
        error: { code: "RATE_LIMITED", message: "Too many requests. Please try again later." },
      });
    },
  });
}

export const loginRateLimiter = createAuthRateLimiter(LOGIN_RATE_LIMIT);
export const registrationRateLimiter = createAuthRateLimiter(REGISTRATION_RATE_LIMIT);
// Keep invitation traffic in its own IP bucket so account registration attempts do not
// consume the invitee's acceptance allowance (and vice versa).
export const invitationAcceptanceRateLimiter = createAuthRateLimiter(REGISTRATION_RATE_LIMIT);
export const invitationPreviewRateLimiter = createAuthRateLimiter(LOGIN_RATE_LIMIT);
