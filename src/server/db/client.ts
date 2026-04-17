import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { requireDatabaseUrl } from "@/server/config/env";
import * as schema from "@/server/db/schema";

let pool: mysql.Pool | undefined;

export function getDb() {
  if (!pool) {
    pool = mysql.createPool({
      uri: requireDatabaseUrl(),
      connectionLimit: 10,
      namedPlaceholders: true
    });
  }

  return drizzle(pool, { schema, mode: "default" });
}
