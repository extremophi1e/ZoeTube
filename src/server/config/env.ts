const requiredAtRuntime = {
  DATABASE_URL: process.env.DATABASE_URL
};

export const env = {
  databaseUrl: requiredAtRuntime.DATABASE_URL,
  youtubeApiKey: process.env.YOUTUBE_API_KEY ?? "",
  openAiApiKey: process.env.OPENAI_API_KEY ?? "",
  openAiModel: process.env.OPENAI_MODEL ?? "gpt-5-mini",
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS ?? "30"),
  passcodeSessionMinutes: Number(process.env.PASSCODE_SESSION_MINUTES ?? "15"),
  isProduction: process.env.NODE_ENV === "production"
};

export function requireDatabaseUrl() {
  if (!env.databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Copy .env.example to .env.local and set your MySQL connection string.");
  }

  return env.databaseUrl;
}
