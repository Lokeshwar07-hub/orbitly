import "dotenv/config";

const nodeEnv = process.env.NODE_ENV;
if (nodeEnv !== "development" && nodeEnv !== "test" && nodeEnv !== "production") {
  throw new Error("NODE_ENV must be development, test, or production.");
}

let databaseUrl: string;
if (nodeEnv === "test") {
  const { testEnv } = await import("./test-env.js");
  databaseUrl = testEnv.TEST_DATABASE_URL;
} else {
  const configuredDatabaseUrl = process.env.DATABASE_URL;
  if (!configuredDatabaseUrl) {
    throw new Error("DATABASE_URL is required.");
  }

  let parsedDatabaseUrl: URL;
  try {
    parsedDatabaseUrl = new URL(configuredDatabaseUrl);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
  }
  if (!["postgres:", "postgresql:"].includes(parsedDatabaseUrl.protocol)) {
    throw new Error("DATABASE_URL must use the PostgreSQL protocol.");
  }

  databaseUrl = configuredDatabaseUrl;
}

const portValue = process.env.PORT ?? "4000";
const port = Number(portValue);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const configuredCorsOrigins = process.env.CORS_ORIGINS;
if (nodeEnv === "production" && !configuredCorsOrigins?.trim()) {
  throw new Error("CORS_ORIGINS must be configured explicitly in production.");
}

const corsOrigins = (configuredCorsOrigins ?? "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (nodeEnv === "production" && corsOrigins.length === 0) {
  throw new Error("CORS_ORIGINS must contain at least one allowed origin in production.");
}

export const env = Object.freeze({
  NODE_ENV: nodeEnv,
  DATABASE_URL: databaseUrl,
  PORT: port,
  CORS_ORIGINS: corsOrigins,
});
