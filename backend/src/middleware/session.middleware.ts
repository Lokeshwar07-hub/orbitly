import session from "express-session";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { PrismaSessionStore } from "../lib/prisma-session-store.js";

export const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const SESSION_COOKIE_NAME = "orbitly.sid";
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: env.SESSION_COOKIE_SAME_SITE,
  path: "/",
  secure: env.NODE_ENV === "production",
};

export function createSessionMiddleware(store: session.Store = new PrismaSessionStore(prisma)) {
  return session({
    store,
    secret: env.SESSION_SECRET,
    name: SESSION_COOKIE_NAME,
    resave: false,
    saveUninitialized: false,
    cookie: { ...SESSION_COOKIE_OPTIONS, maxAge: SESSION_MAX_AGE_MS },
  });
}
