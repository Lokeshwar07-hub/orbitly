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

for (const origin of corsOrigins) {
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new Error("CORS_ORIGINS must contain valid origin URLs.");
  }
  if (
    !["http:", "https:"].includes(parsedOrigin.protocol) ||
    parsedOrigin.origin !== origin ||
    parsedOrigin.username !== "" ||
    parsedOrigin.password !== ""
  ) {
    throw new Error("CORS_ORIGINS entries must be exact HTTP(S) origins without paths or credentials.");
  }
  if (nodeEnv === "production" && parsedOrigin.protocol !== "https:") {
    throw new Error("CORS_ORIGINS entries must use HTTPS in production.");
  }
}

const configuredTrustProxyHops = process.env.TRUST_PROXY_HOPS ?? "0";
const trustProxyHops = Number(configuredTrustProxyHops);
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 10) {
  throw new Error("TRUST_PROXY_HOPS must be an integer between 0 and 10.");
}

const configuredSameSite = process.env.SESSION_COOKIE_SAME_SITE ?? "lax";
if (!["strict", "lax", "none"].includes(configuredSameSite)) {
  throw new Error("SESSION_COOKIE_SAME_SITE must be strict, lax, or none.");
}
if (configuredSameSite === "none" && nodeEnv !== "production") {
  throw new Error("SESSION_COOKIE_SAME_SITE=none is allowed only in production, where cookies are Secure.");
}

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret || Buffer.byteLength(sessionSecret, "utf8") < 32) {
  throw new Error("SESSION_SECRET must contain at least 32 bytes of randomly generated secret material.");
}

export const env = Object.freeze({
  NODE_ENV: nodeEnv,
  DATABASE_URL: databaseUrl,
  PORT: port,
  CORS_ORIGINS: corsOrigins,
  SESSION_SECRET: sessionSecret,
  TRUST_PROXY_HOPS: trustProxyHops,
  SESSION_COOKIE_SAME_SITE: configuredSameSite as "strict" | "lax" | "none",
});
