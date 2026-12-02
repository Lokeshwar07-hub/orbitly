import type { RequestHandler } from "express";

export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = Date.now();

  res.on("finish", () => {
    console.info(
      JSON.stringify({
        method: req.method,
        path: req.originalUrl.split("?", 1)[0],
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
      }),
    );
  });

  next();
};
