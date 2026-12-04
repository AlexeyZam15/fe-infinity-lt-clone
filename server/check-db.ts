import { DB } from "https://deno.land/x/sqlite@v3.9.1/mod.ts";
const dbPath = "./server/db/sqlite.db";
const db = new DB(dbPath);
try {
  const games = db.query<[string, string, number]>("SELECT nid, title, LENGTH(chapters) as chap_len FROM games");
  console.log("Total games in DB:", games.length);
  for (const [nid, title, chapLen] of games) {
    console.log("- NID: " + nid + ", Title: " + title + ", Chapters JSON length: " + chapLen);
  }
} catch (e) {
  console.error("Query failed:", e);
} finally {
  db.close();
}