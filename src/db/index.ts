import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema.ts";

export const pool = mysql.createPool({
  uri: process.env.DATABASE_URL ?? "mysql://root:@localhost:3306/belajar_vibe_coding",
});

export const db = drizzle(pool, { schema, mode: "default" });

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`);
    return true;
  } catch {
    return false;
  }
}
