import { DB } from "https://deno.land/x/sqlite@v3.9.1/mod.ts";
const dbPath = "./server/db/sqlite.db";
const db = new DB(dbPath);
try {
  db.query("DELETE FROM games WHERE nid = '_sporeborn-legacy'");
  console.log("Successfully deleted '_sporeborn-legacy' from the database.");
  
  const remaining = db.query<[number]>("SELECT COUNT(*) FROM games");
  console.log("Remaining games in DB:", remaining[0][0]);
} catch (e) {
  console.error("Cleanup failed:", e);
} finally {
  db.close();
}