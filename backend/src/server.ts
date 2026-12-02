import { app } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";

const server = app.listen(env.PORT, () => {
  console.info(`Orbitly API listening on port ${env.PORT} (${env.NODE_ENV}).`);
});

server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(`Server failed to start (${error.code ?? error.name}).`);
  process.exitCode = 1;
});

let shuttingDown = false;
let cleanupStarted = false;
let exitCodeFinalized = false;
let shutdownWasForced = false;
let shutdownFailed = false;
let httpDrainTimeout: NodeJS.Timeout | undefined;

const finalizeShutdown = (serverError?: Error) => {
  if (cleanupStarted) return;
  cleanupStarted = true;

  if (httpDrainTimeout) {
    clearTimeout(httpDrainTimeout);
    httpDrainTimeout = undefined;
  }

  if (serverError) {
    shutdownFailed = true;
    const errorName = serverError instanceof Error ? serverError.name : "UnknownError";
    console.error(`HTTP server shutdown failed (${errorName}).`);
  }

  void Promise.resolve()
    .then(() => prisma.$disconnect())
    .then(() => {
      if (exitCodeFinalized) return;
      exitCodeFinalized = true;
      process.exitCode = shutdownFailed || shutdownWasForced ? 1 : 0;
    })
    .catch((error: unknown) => {
      if (exitCodeFinalized) return;
      exitCodeFinalized = true;
      const errorName = error instanceof Error ? error.name : "UnknownError";
      console.error(`Prisma shutdown failed (${errorName}).`);
      process.exitCode = 1;
    });
};

const shutdown = (signal: NodeJS.Signals) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`Received ${signal}; shutting down.`);

  // This deadline bounds HTTP connection draining only; Prisma cleanup may finish afterward.
  httpDrainTimeout = setTimeout(() => {
    if (cleanupStarted) return;
    shutdownWasForced = true;
    shutdownFailed = true;
    console.warn("HTTP connection drain timed out; closing remaining connections.");

    try {
      server.closeAllConnections();
    } catch (error: unknown) {
      const errorName = error instanceof Error ? error.name : "UnknownError";
      console.error(`HTTP connection force-close failed (${errorName}).`);
    }

    finalizeShutdown();
  }, 10_000);

  try {
    server.close((serverError?: Error) => {
      if (cleanupStarted) return;
      finalizeShutdown(serverError);
    });
  } catch (error: unknown) {
    finalizeShutdown(error instanceof Error ? error : new Error("HTTP server close failed."));
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
