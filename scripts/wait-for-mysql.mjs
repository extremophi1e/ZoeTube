import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
const timeoutMs = Number(process.env.MYSQL_WAIT_TIMEOUT_MS ?? "60000");
const retryDelayMs = Number(process.env.MYSQL_WAIT_RETRY_MS ?? "2000");

if (!databaseUrl) {
  throw new Error("DATABASE_URL is not configured.");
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
