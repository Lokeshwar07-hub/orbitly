import type { ErrorRequestHandler } from "express";
import { env } from "../config/env.js";

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (env.NODE_ENV !== "test") {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`Request failed (${errorName}).`);
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      status: "error",
      error: { code: error.code, message: error.message },
    });
    return;
  }

  const parserError = error as { status?: unknown; type?: unknown } | null;
  if (parserError?.type === "entity.parse.failed" || parserError?.status === 400) {
    res.status(400).json({
      status: "error",
      error: { code: "BAD_REQUEST", message: "The request body is invalid." },
    });
    return;
  }

  if (parserError?.type === "entity.too.large" || parserError?.status === 413) {
    res.status(413).json({
      status: "error",
      error: { code: "PAYLOAD_TOO_LARGE", message: "The request body is too large." },
    });
    return;
  }

  res.status(500).json({
    status: "error",
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
      ...(env.NODE_ENV === "development" && error instanceof Error
        ? { detail: error.message }
        : {}),
    },
  });
};
