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

async function tableExists(client, tableName) {
  const result = await client.query(
    "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1) AS exists",
    [tableName]
  );

  return Boolean(result.rows[0]?.exists);
}

const databaseUrl = resolveDatabaseUrl();
if (!databaseUrl) {
  throw new Error(
    "Postgres is not configured. Set DATABASE_URL (preferred) or POSTGRES_HOST/POSTGRES_PORT/POSTGRES_DATABASE/POSTGRES_USER/POSTGRES_PASSWORD."
  );
}

const client = new pg.Client({
  connectionString: databaseUrl
});

await client.connect();

try {
  const shouldPrepareExistingSchema = await tableExists(client, "households");

  if (shouldPrepareExistingSchema) {
    await client.query("BEGIN");

    await client.query(`
    CREATE TABLE IF NOT EXISTS "children" (
      "id" uuid PRIMARY KEY NOT NULL,
      "household_id" uuid NOT NULL,
      "name" varchar(80) NOT NULL,
      "theme_preference" varchar(16) DEFAULT 'pink' NOT NULL,
      "time_limit_end_behavior" varchar(16) DEFAULT 'sound' NOT NULL,
      "time_limit_sound_repeat_seconds" integer DEFAULT 10 NOT NULL,
      "daily_watch_limit_enabled" boolean DEFAULT false NOT NULL,
      "daily_watch_limit_minutes" integer DEFAULT 60 NOT NULL,
      "daily_watch_reset_time" varchar(5) DEFAULT '00:00' NOT NULL,
      "daily_watch_reset_timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "created_at" timestamp DEFAULT now() NOT NULL,
      "updated_at" timestamp DEFAULT now() NOT NULL
    )
  `);

    await client.query(`ALTER TABLE IF EXISTS "parent_users" ADD COLUMN IF NOT EXISTS "selected_child_id" uuid`);
    await client.query(`ALTER TABLE IF EXISTS "playlists" ADD COLUMN IF NOT EXISTS "child_id" uuid`);
    await client.query(`ALTER TABLE IF EXISTS "playback_sessions" ADD COLUMN IF NOT EXISTS "child_id" uuid`);
    await client.query(`ALTER TABLE IF EXISTS "watch_sessions" ADD COLUMN IF NOT EXISTS "child_id" uuid`);
    await client.query(`ALTER TABLE IF EXISTS "watch_playback_intervals" ADD COLUMN IF NOT EXISTS "child_id" uuid`);

    await client.query(`
    INSERT INTO "children" (
      "id",
      "household_id",
      "name",
      "theme_preference",
      "time_limit_end_behavior",
      "time_limit_sound_repeat_seconds",
      "daily_watch_limit_enabled",
      "daily_watch_limit_minutes",
      "daily_watch_reset_time",
      "daily_watch_reset_timezone",
      "sort_order",
      "created_at",
      "updated_at"
    )
    SELECT
      md5(households."id"::text || ':zoetube-child')::uuid,
      households."id",
      COALESCE(NULLIF(households."child_name", ''), 'Child'),
      COALESCE(parent_settings."theme_preference", 'pink'),
      COALESCE(parent_settings."time_limit_end_behavior", 'sound'),
      COALESCE(parent_settings."time_limit_sound_repeat_seconds", 10),
      COALESCE(parent_settings."daily_watch_limit_enabled", false),
      COALESCE(parent_settings."daily_watch_limit_minutes", 60),
      COALESCE(parent_settings."daily_watch_reset_time", '00:00'),
      COALESCE(parent_settings."daily_watch_reset_timezone", 'UTC'),
      0,
      NOW(),
      NOW()
    FROM "households" households
    LEFT JOIN LATERAL (
      SELECT
        "theme_preference",
        "time_limit_end_behavior",
        "time_limit_sound_repeat_seconds",
        "daily_watch_limit_enabled",
        "daily_watch_limit_minutes",
        "daily_watch_reset_time",
        "daily_watch_reset_timezone"
      FROM "parent_users"
      WHERE "parent_users"."household_id" = households."id"
      ORDER BY "parent_users"."created_at" ASC
      LIMIT 1
    ) parent_settings ON true
    WHERE NOT EXISTS (
      SELECT 1
      FROM "children"
      WHERE "children"."household_id" = households."id"
    )
  `);

    await client.query(`
    UPDATE "parent_users"
    SET "selected_child_id" = first_child."id"
    FROM "children" first_child
    WHERE first_child."household_id" = "parent_users"."household_id"
      AND first_child."sort_order" = 0
      AND "parent_users"."selected_child_id" IS NULL
  `);

    await client.query(`
    UPDATE "playlists"
    SET "child_id" = first_child."id"
    FROM "children" first_child
    WHERE first_child."household_id" = "playlists"."household_id"
      AND first_child."sort_order" = 0
      AND "playlists"."child_id" IS NULL
  `);

    await client.query(`
    UPDATE "playback_sessions"
    SET "child_id" = first_child."id"
    FROM "children" first_child
    WHERE first_child."household_id" = "playback_sessions"."household_id"
      AND first_child."sort_order" = 0
      AND "playback_sessions"."child_id" IS NULL
  `);

    await client.query(`
    UPDATE "watch_sessions"
    SET "child_id" = first_child."id"
    FROM "children" first_child
    WHERE first_child."household_id" = "watch_sessions"."household_id"
      AND first_child."sort_order" = 0
      AND "watch_sessions"."child_id" IS NULL
  `);

    await client.query(`
    UPDATE "watch_playback_intervals"
    SET "child_id" = watch_session."child_id"
    FROM "watch_sessions" watch_session
    WHERE watch_session."id" = "watch_playback_intervals"."watch_session_id"
      AND "watch_playback_intervals"."child_id" IS NULL
  `);

    await client.query(`ALTER TABLE IF EXISTS "playlists" ALTER COLUMN "child_id" SET NOT NULL`);
    await client.query(`ALTER TABLE IF EXISTS "playback_sessions" ALTER COLUMN "child_id" SET NOT NULL`);
    await client.query(`ALTER TABLE IF EXISTS "watch_sessions" ALTER COLUMN "child_id" SET NOT NULL`);
    await client.query(`ALTER TABLE IF EXISTS "watch_playback_intervals" ALTER COLUMN "child_id" SET NOT NULL`);

    await client.query(`DROP INDEX IF EXISTS "watch_sessions_household_started_at_idx"`);
    await client.query(`DROP INDEX IF EXISTS "watch_playback_intervals_household_started_at_idx"`);
    await client.query(
      `CREATE INDEX IF NOT EXISTS "children_household_sort_order_idx" ON "children" USING btree ("household_id","sort_order")`
    );
    await client.query(
      `CREATE INDEX IF NOT EXISTS "playlists_household_child_sort_order_idx" ON "playlists" USING btree ("household_id","child_id","sort_order")`
    );
    await client.query(
      `CREATE INDEX IF NOT EXISTS "watch_sessions_household_child_started_at_idx" ON "watch_sessions" USING btree ("household_id","child_id","started_at")`
    );
    await client.query(
      `CREATE INDEX IF NOT EXISTS "watch_playback_intervals_household_child_started_at_idx" ON "watch_playback_intervals" USING btree ("household_id","child_id","started_at")`
    );

    await client.query("COMMIT");
  }
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  const message = error instanceof Error ? error.message : "Unknown migration error.";
  throw new Error(`Unable to prepare family child schema: ${message}`);
} finally {
  await client.end();
}
