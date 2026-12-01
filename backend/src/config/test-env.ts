const TEST_DATABASE_NAME = "orbitly_test";

function parsePostgresUrl(value: string, variableName: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variableName} must be a valid PostgreSQL URL.`);
  }

  if (!(["postgres:", "postgresql:"] as string[]).includes(url.protocol)) {
    throw new Error(`${variableName} must use the postgres:// or postgresql:// scheme.`);
  }
  if (!url.hostname) {
    throw new Error(`${variableName} must include a database host.`);
  }

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error(`${variableName} must contain a valid database name.`);
  }
  if (!databaseName) {
    throw new Error(`${variableName} must include a database name.`);
  }

  return url;
}

function targetsSameDatabase(first: URL, second: URL): boolean {
  const firstDatabase = decodeURIComponent(first.pathname.slice(1));
  const secondDatabase = decodeURIComponent(second.pathname.slice(1));
  const firstPort = first.port || "5432";
  const secondPort = second.port || "5432";

  return (
    first.hostname.toLowerCase() === second.hostname.toLowerCase() &&
    firstPort === secondPort &&
    firstDatabase === secondDatabase
  );
}

const environment = process.env;

if (environment.NODE_ENV !== "test") {
  throw new Error('Test database configuration requires NODE_ENV="test".');
}

const testDatabaseUrl = environment.TEST_DATABASE_URL;
if (!testDatabaseUrl) {
  throw new Error("TEST_DATABASE_URL is required; DATABASE_URL is never used for tests.");
}

const parsedTestDatabaseUrl = parsePostgresUrl(testDatabaseUrl, "TEST_DATABASE_URL");
const testDatabaseName = decodeURIComponent(parsedTestDatabaseUrl.pathname.slice(1));
if (testDatabaseName !== TEST_DATABASE_NAME) {
  throw new Error(`TEST_DATABASE_URL must target the database named ${TEST_DATABASE_NAME}.`);
}

if (environment.DATABASE_URL) {
  const parsedApplicationDatabaseUrl = parsePostgresUrl(environment.DATABASE_URL, "DATABASE_URL");
  if (targetsSameDatabase(parsedTestDatabaseUrl, parsedApplicationDatabaseUrl)) {
    throw new Error("TEST_DATABASE_URL must not target the same database as DATABASE_URL.");
  }
}

export const testEnv = Object.freeze({
  NODE_ENV: "test" as const,
  TEST_DATABASE_URL: testDatabaseUrl,
});
