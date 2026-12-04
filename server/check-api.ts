import { handleListGames } from "./routes/list-games.ts";
import { handleGetGame } from "./routes/get-game.ts";

console.log("=== Testing handleListGames ===");
try {
  const res = await handleListGames(new Request("http://localhost/api/games"));
  const text = await res.text();
  console.log("Status:", res.status);
  try {
    const data = JSON.parse(text);
    console.log("Success:", data.success);
    console.log("Games count:", data.games?.length);
    if (data.games && data.games.length > 0) {
      const game = data.games[0];
      console.log("First game nid:", game.nid);
      console.log("First game directory:", game.directory);
      console.log("First game top-level keys:", Object.keys(game).join(", "));
    }
  } catch (e) {
    console.log("Failed to parse JSON:", e.message);
    console.log("Raw text (first 200):", text.substring(0, 200));
  }
} catch (e) {
  console.error("handleListGames threw:", e);
}

console.log("\n=== Testing handleGetGame ===");
try {
  const res = await handleGetGame(new Request("http://localhost/api/games/_sporeborn-legacy"));
  const text = await res.text();
  console.log("Status:", res.status);
  try {
    const data = JSON.parse(text);
    console.log("Success:", data.success);
    console.log("Game nid:", data.game?.nid);
    console.log("creationError:", data.creationError);
  } catch (e) {
    console.log("Failed to parse JSON:", e.message);
    console.log("Raw text (first 200):", text.substring(0, 200));
  }
} catch (e) {
  console.error("handleGetGame threw:", e);
}