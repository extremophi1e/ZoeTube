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

export const env = {
  databaseUrl: resolveDatabaseUrl(),
  youtubeApiKey: process.env.YOUTUBE_API_KEY ?? "",
  openAiApiKey: process.env.OPENAI_API_KEY ?? "",
  openAiModel: process.env.OPENAI_MODEL ?? "gpt-5-nano",
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS ?? "30"),
  passcodeSessionMinutes: Number(process.env.PASSCODE_SESSION_MINUTES ?? "15"),
  isProduction: process.env.NODE_ENV === "production"
};

export function requireDatabaseUrl() {
  if (!env.databaseUrl) {
    throw new Error(
      "MySQL is not configured. Set DATABASE_URL (preferred) or MYSQL_HOST/MYSQL_PORT/MYSQL_DATABASE/MYSQL_USER/MYSQL_PASSWORD."
    );
  }

  return env.databaseUrl;
}
