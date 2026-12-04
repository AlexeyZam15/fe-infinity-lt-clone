import { DB } from "https://deno.land/x/sqlite@v3.9.1/mod.ts";
const dbPath = "./server/db/sqlite.db";
const db = new DB(dbPath);
try {
  const query = db.query<[string, string, string, string, string, string, string]>(
    "SELECT chapters, characters, used_portraits, world_summary, initial_game_idea, dead_characters, previous_chapter_music FROM games WHERE nid = '_sporeborn-legacy'"
  );
  if (query.length === 0) { console.log("Game not found"); db.close(); Deno.exit(0); }
  const [ch, chars, up, ws, igi, dc, pcm] = query[0];
  
  const check = (name: string, raw: string) => {
    if (!raw) { console.log("- " + name + ": (empty)"); return; }
    try {
      const parsed = JSON.parse(raw);
      const type = Array.isArray(parsed) ? "Array(" + parsed.length + ")" : typeof parsed;
      console.log("- " + name + ": OK (" + type + ")");
    } catch (e) {
      console.log("- " + name + ": BROKEN JSON! Length=" + raw.length + " Error=" + e.message);
      console.log("  First 100 chars: " + raw.substring(0, 100));
    }
  };
  
  check("chapters", ch);
  check("characters", chars);
  check("used_portraits", up);
  check("world_summary", ws);
  check("initial_game_idea", igi);
  check("dead_characters", dc);
  check("previous_chapter_music", pcm);
} catch (e) {
  console.error("Query failed:", e);
} finally {
  db.close();
}