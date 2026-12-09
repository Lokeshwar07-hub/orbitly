import type { PrismaClient } from "../../src/generated/prisma/client.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PrismaSessionStore } from "../../src/lib/prisma-session-store.js";

const future = () => new Date(Date.now() + 60_000);

function makeSession(expiresAt = future()) {
  return {
    cookie: {
      originalMaxAge: 60_000,
      expires: expiresAt,
      httpOnly: true,
      sameSite: "lax" as const,
      secure: true,
      path: "/",
    },
    userId: "user-123",
  };
}

function makeStore() {
  const prisma = {
    session: {
      findUnique: vi.fn(),
      upsert: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  } as unknown as PrismaClient;

  return { store: new PrismaSessionStore(prisma), prisma };
}

function callGet(store: PrismaSessionStore, sid: string) {
  return new Promise<{ error: unknown; value?: unknown }>((resolve) => {
    store.get(sid, (error, value) => resolve({ error, value }));
  });
}

function callStoreMethod(
  method: (callback: (error?: unknown) => void) => void,
): Promise<unknown> {
  return new Promise((resolve) => method((error) => resolve(error)));
}

afterEach(() => vi.restoreAllMocks());

describe("PrismaSessionStore", () => {
  it("retrieves a valid session and preserves cookie metadata", async () => {
    const { store, prisma } = makeStore();
    const data = makeSession();
    vi.mocked(prisma.session.findUnique).mockResolvedValue({
      sid: "sid-1",
      data,
      expiresAt: future(),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const result = await callGet(store, "sid-1");

    expect(result.error).toBeNull();
    expect(result.value).toMatchObject({
      userId: "user-123",
      cookie: { httpOnly: true, sameSite: "lax", secure: true, path: "/" },
    });
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
  });

  it("returns null for a missing session", async () => {
    const { store, prisma } = makeStore();
    vi.mocked(prisma.session.findUnique).mockResolvedValue(null);

    const result = await callGet(store, "missing");

    expect(result).toEqual({ error: null, value: null });
  });

  it("deletes and does not return an expired session", async () => {
    const { store, prisma } = makeStore();
    vi.mocked(prisma.session.findUnique).mockResolvedValue({
      sid: "sid-expired",
      data: makeSession(new Date(Date.now() - 1_000)),
      expiresAt: new Date(Date.now() - 1_000),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const result = await callGet(store, "sid-expired");

    expect(result).toEqual({ error: null, value: null });
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { sid: "sid-expired", expiresAt: { lte: expect.any(Date) } },
    });
  });

  it("rejects malformed stored session JSON through the callback", async () => {
    const { store, prisma } = makeStore();
    vi.mocked(prisma.session.findUnique).mockResolvedValue({
      sid: "sid-malformed",
      data: { cookie: "not-an-object" },
      expiresAt: future(),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as never);

    const result = await callGet(store, "sid-malformed");

    expect(result.value).toBeUndefined();
    expect(result.error).toBeInstanceOf(Error);
    expect((result.error as Error).message).toContain("invalid shape");
  });

  it("serializes cookie metadata and saves a new session", async () => {
    const { store, prisma } = makeStore();
    const data = makeSession();
    const error = await callStoreMethod((callback) => store.set("sid-new", data, callback));

    expect(error).toBeNull();
    const call = vi.mocked(prisma.session.upsert).mock.calls[0]?.[0];
    expect(call?.where).toEqual({ sid: "sid-new" });
    expect(call?.create.sid).toBe("sid-new");
    expect(call?.create.expiresAt).toEqual(data.cookie.expires);
    expect(call?.create.data).toMatchObject({
      userId: "user-123",
      cookie: { httpOnly: true, originalMaxAge: 60_000 },
    });
    expect(JSON.stringify(call?.create.data)).not.toContain("password");
  });

  it("updates an existing session through upsert", async () => {
    const { store, prisma } = makeStore();
    const data = makeSession();

    await callStoreMethod((callback) => store.set("sid-existing", data, callback));

    const call = vi.mocked(prisma.session.upsert).mock.calls[0]?.[0];
    expect(call?.update.data).toMatchObject({ userId: "user-123" });
    expect(call?.update.expiresAt).toEqual(data.cookie.expires);
  });

  it("destroys a session by id", async () => {
    const { store, prisma } = makeStore();
    const error = await callStoreMethod((callback) => store.destroy("sid-1", callback));

    expect(error).toBeNull();
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { sid: "sid-1" } });
  });

  it("touches only an unexpired row and updates its expiry", async () => {
    const { store, prisma } = makeStore();
    const data = makeSession();
    const error = await callStoreMethod((callback) => store.touch("sid-1", data, callback));

    expect(error).toBeUndefined();
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { sid: "sid-1", expiresAt: { gt: expect.any(Date) } },
      data: { expiresAt: data.cookie.expires },
    });
  });

  it("does not revive an expired session during touch", async () => {
    const { store, prisma } = makeStore();
    const error = await callStoreMethod((callback) =>
      store.touch("sid-expired", makeSession(new Date(Date.now() - 1_000)), callback),
    );

    expect(error).toBeUndefined();
    expect(prisma.session.updateMany).not.toHaveBeenCalled();
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({
      where: { sid: "sid-expired", expiresAt: { lte: expect.any(Date) } },
    });
  });

  it("returns database errors through get and set callbacks", async () => {
    const { store, prisma } = makeStore();
    const databaseError = new Error("database unavailable");
    vi.mocked(prisma.session.findUnique).mockRejectedValue(databaseError);
    expect((await callGet(store, "sid-1")).error).toBe(databaseError);

    vi.mocked(prisma.session.upsert).mockRejectedValue(databaseError);
    expect(await callStoreMethod((callback) => store.set("sid-1", makeSession(), callback))).toBe(
      databaseError,
    );
  });

  it("returns database errors through destroy and touch callbacks", async () => {
    const { store, prisma } = makeStore();
    const databaseError = new Error("database unavailable");
    vi.mocked(prisma.session.deleteMany).mockRejectedValue(databaseError);
    expect(await callStoreMethod((callback) => store.destroy("sid-1", callback))).toBe(databaseError);

    vi.mocked(prisma.session.updateMany).mockRejectedValue(databaseError);
    expect(await callStoreMethod((callback) => store.touch("sid-1", makeSession(), callback))).toBe(
      databaseError,
    );
  });

  it("rejects sessions without a finite cookie expiry", async () => {
    const { store } = makeStore();
    const data = makeSession();
    data.cookie.expires = null as unknown as Date;

    const error = await callStoreMethod((callback) => store.set("sid-no-expiry", data, callback));

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("finite expiration");
  });

  it("does not invoke a store callback twice when it throws", async () => {
    const { store } = makeStore();
    const callback = vi.fn(() => {
      throw new Error("callback failed");
    });

    store.set("sid-throwing-callback", makeSession(), callback);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(callback).toHaveBeenCalledTimes(1);
  });
});
