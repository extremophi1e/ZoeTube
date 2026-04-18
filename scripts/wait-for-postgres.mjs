import pg from "pg";

function resolveDatabaseUrl() {
  const directUrl = process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? process.env.POSTGRESQL_URL;
  if (directUrl) {
    return directUrl;
  }

  const host = process.env.POSTGRES_HOST ?? process.env.PGHOST ?? process.env.DB_HOST ?? process.env.DBHOST;
  const port = process.env.POSTGRES_PORT ?? process.env.PGPORT ?? process.env.DB_PORT ?? process.env.DBPORT ?? "5432";
  const database =
    process.env.POSTGRES_DATABASE ??
    process.env.POSTGRES_DB ??
    process.env.PGDATABASE ??
    process.env.DB_DATABASE ??
    process.env.DB_NAME;
  const user = process.env.POSTGRES_USER ?? process.env.PGUSER ?? process.env.DB_USER ?? process.env.DB_USERNAME;
  const password = process.env.POSTGRES_PASSWORD ?? process.env.PGPASSWORD ?? process.env.DB_PASSWORD ?? "";
  const sslMode = process.env.POSTGRES_SSLMODE ?? process.env.PGSSLMODE;

  if (!host || !database || !user) {
    return "";
  }

  const encodedUser = encodeURIComponent(user);
  const encodedPassword = encodeURIComponent(password);
  const encodedDatabase = encodeURIComponent(database);
  const authSegment = password.length > 0 ? `${encodedUser}:${encodedPassword}` : encodedUser;
  const search = new URLSearchParams();

  if (sslMode) {
    search.set("sslmode", sslMode);
  }

  const queryString = search.toString();
  return `postgresql://${authSegment}@${host}:${port}/${encodedDatabase}${queryString ? `?${queryString}` : ""}`;
}

const databaseUrl = resolveDatabaseUrl();
const timeoutMs = Number(process.env.POSTGRES_WAIT_TIMEOUT_MS ?? "60000");
const retryDelayMs = Number(process.env.POSTGRES_WAIT_RETRY_MS ?? "2000");

if (!databaseUrl) {
  throw new Error(
    "Postgres is not configured. Set DATABASE_URL (preferred) or POSTGRES_HOST/POSTGRES_PORT/POSTGRES_DATABASE/POSTGRES_USER/POSTGRES_PASSWORD."
  );
}

const startedAt = Date.now();
const { Client } = pg;

while (Date.now() - startedAt < timeoutMs) {
  const client = new Client({
    connectionString: databaseUrl
  });

  try {
    await client.connect();
    await client.query("SELECT 1");
    await client.end();
    process.exit(0);
  } catch (error) {
    try {
      await client.end();
    } catch {
      // Ignore cleanup failures while retrying startup.
    }

    const message = error instanceof Error ? error.message : "Unknown Postgres error.";
    console.log(`Waiting for Postgres: ${message}`);
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
  }
}

throw new Error(`Postgres was not ready within ${timeoutMs}ms.`);
