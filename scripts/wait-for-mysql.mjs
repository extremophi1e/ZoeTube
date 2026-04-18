import mysql from "mysql2/promise";

function resolveDatabaseUrl() {
  const directUrl = process.env.DATABASE_URL ?? process.env.MYSQL_URL;
  if (directUrl) {
    return directUrl;
  }

  const host = process.env.MYSQLHOST ?? process.env.MYSQL_HOST ?? process.env.DB_HOST ?? process.env.DBHOST;
  const port = process.env.MYSQLPORT ?? process.env.MYSQL_PORT ?? process.env.DB_PORT ?? process.env.DBPORT ?? "3306";
  const database =
    process.env.MYSQLDATABASE ?? process.env.MYSQL_DATABASE ?? process.env.DB_DATABASE ?? process.env.DB_NAME;
  const user = process.env.MYSQLUSER ?? process.env.MYSQL_USER ?? process.env.DB_USER ?? process.env.DB_USERNAME;
  const password = process.env.MYSQLPASSWORD ?? process.env.MYSQL_PASSWORD ?? process.env.DB_PASSWORD ?? "";

  if (!host || !database || !user) {
    return "";
  }

  const encodedUser = encodeURIComponent(user);
  const encodedPassword = encodeURIComponent(password);
  const encodedDatabase = encodeURIComponent(database);
  const authSegment = password.length > 0 ? `${encodedUser}:${encodedPassword}` : encodedUser;

  return `mysql://${authSegment}@${host}:${port}/${encodedDatabase}`;
}

const databaseUrl = resolveDatabaseUrl();
const timeoutMs = Number(process.env.MYSQL_WAIT_TIMEOUT_MS ?? "60000");
const retryDelayMs = Number(process.env.MYSQL_WAIT_RETRY_MS ?? "2000");

if (!databaseUrl) {
  throw new Error(
    "MySQL is not configured. Set DATABASE_URL (preferred) or MYSQL_HOST/MYSQL_PORT/MYSQL_DATABASE/MYSQL_USER/MYSQL_PASSWORD."
  );
}

const startedAt = Date.now();

while (Date.now() - startedAt < timeoutMs) {
  try {
    const connection = await mysql.createConnection(databaseUrl);
    await connection.query("SELECT 1");
    await connection.end();
    process.exit(0);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown MySQL error.";
    console.log(`Waiting for MySQL: ${message}`);
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
  }
}

throw new Error(`MySQL was not ready within ${timeoutMs}ms.`);
