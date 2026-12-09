import session from "express-session";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";

type StoreCallback = (error?: Error | null) => void;
type TouchCallback = (error?: Error | null) => void;

function once<T extends (...args: never[]) => void>(callback: T): T {
  let called = false;
  return ((...args: Parameters<T>) => {
    if (called) return;
    called = true;
    callback(...args);
  }) as T;
}

function toExpiryDate(sessionData: session.SessionData): Date {
  const expires = sessionData.cookie.expires;
  const expiresAt = expires instanceof Date ? expires : new Date(expires ?? NaN);

  if (!Number.isFinite(expiresAt.getTime())) {
    throw new Error("Session cookie must have a finite expiration date.");
  }

  return expiresAt;
}

function toJsonValue(value: session.SessionData): Prisma.InputJsonValue {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) {
    throw new Error("Session data could not be serialized.");
  }

  return JSON.parse(serialized) as Prisma.InputJsonValue;
}

function isSessionData(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof value.cookie === "object" &&
    value.cookie !== null &&
    !Array.isArray(value.cookie)
  );
}

/** PostgreSQL session storage backed by Orbitly's shared Prisma client. */
export class PrismaSessionStore extends session.Store {
  constructor(private readonly prisma: PrismaClient) {
    super();
  }

  get(sid: string, callback: (error: unknown, session?: session.SessionData | null) => void): void {
    const complete = once(callback);
    void this.prisma.session
      .findUnique({ where: { sid } })
      .then(async (stored) => {
        if (!stored) {
          complete(null, null);
          return;
        }

        if (stored.expiresAt.getTime() <= Date.now()) {
          await this.prisma.session.deleteMany({
            where: { sid, expiresAt: { lte: new Date() } },
          });
          complete(null, null);
          return;
        }

        if (!isSessionData(stored.data)) {
          complete(new Error("Stored session data has an invalid shape."));
          return;
        }

        complete(null, stored.data as unknown as session.SessionData);
      })
      .catch((error: unknown) => complete(error));
  }

  set(sid: string, sessionData: session.SessionData, callback?: StoreCallback): void {
    const complete = callback ? once(callback) : undefined;
    void Promise.resolve()
      .then(() => {
        const expiresAt = toExpiryDate(sessionData);
        if (expiresAt.getTime() <= Date.now()) {
          throw new Error("Cannot save an expired session.");
        }

        const data = toJsonValue(sessionData);
        return this.prisma.session.upsert({
          where: { sid },
          create: { sid, data, expiresAt },
          update: { data, expiresAt },
        });
      })
      .then(() => complete?.(null))
      .catch((error: unknown) => complete?.(error instanceof Error ? error : new Error("Session save failed.")));
  }

  destroy(sid: string, callback?: StoreCallback): void {
    const complete = callback ? once(callback) : undefined;
    void this.prisma.session
      .deleteMany({ where: { sid } })
      .then(() => complete?.(null))
      .catch((error: unknown) => complete?.(error instanceof Error ? error : new Error("Session destroy failed.")));
  }

  override touch(sid: string, sessionData: session.SessionData, callback?: TouchCallback): void {
    const complete = callback ? once(callback) : undefined;
    void Promise.resolve()
      .then(() => {
        const expiresAt = toExpiryDate(sessionData);
        const now = new Date();

        if (expiresAt.getTime() <= now.getTime()) {
          return this.prisma.session.deleteMany({
            where: { sid, expiresAt: { lte: now } },
          });
        }

        return this.prisma.session.updateMany({
          where: { sid, expiresAt: { gt: now } },
          data: { expiresAt },
        });
      })
      .then(() => complete?.())
      .catch((error: unknown) => {
        complete?.(error instanceof Error ? error : new Error("Session touch failed."));
      });
  }
}
