import { DB } from "https://deno.land/x/sqlite@v3.9.1/mod.ts";
import { join } from "https://deno.land/std@0.224.0/path/mod.ts";

// Утилита для перепривязки портрета к персонажу в БД
//
// Использование:
//   deno run --allow-all server/scripts/rebind-portrait.ts <gameNid> <characterNid> <newPortraitName>
//
// Пример для Snirk:
//   deno run --allow-all server/scripts/rebind-portrait.ts _-.ltproj Snirk Snirk

const args = Deno.args;
if (args.length < 3) {
  console.error(`
Использование:
  deno run --allow-all server/scripts/rebind-portrait.ts <gameNid> <characterNid> <newPortraitName>

Пример (перепривязать Snirk к Snirk.png):
  deno run --allow-all server/scripts/rebind-portrait.ts _-.ltproj Snirk Snirk

Пример (показать всех персонажей игры):
  deno run --allow-all server/scripts/rebind-portrait.ts _-.ltproj --list
`);
  Deno.exit(1);
}

const [gameNid, characterNid, newPortraitName] = args;
const dbPath = join(Deno.cwd(), "db", "sqlite.db");

const db = new DB(dbPath);

// Функция для чтения всей игры
const rows = db.query(
  "SELECT nid, data FROM games WHERE nid = ? OR directory = ?",
  [gameNid, gameNid]
);

if (rows.length === 0) {
  console.error(`Игра не найдена: ${gameNid}`);
  Deno.exit(1);
}

const [nid, dataJson] = rows[0];
const game = JSON.parse(dataJson as string);

console.log(`\n=== Игра: ${game.title} (${nid}) ===\n`);

// Список всех персонажей
if (characterNid === "--list") {
  console.log("Все персонажи в игре:\n");
  console.log("NID".padEnd(20), "Имя".padEnd(25), "Текущий портрет");
  console.log("-".repeat(80));

  for (const character of game.characters || []) {
    const charNid = character.unitData?.nid || character.characterIdea?.firstName || "???";
    const firstName = character.characterIdea?.firstName || "???";
    const portrait = character.portraitMetadata?.originalName || "(нет)";

    // Помечаем персонажей использующих чужие портреты
    const isWrong = portrait !== charNid && portrait !== firstName;
    const marker = isWrong ? " ⚠️ " : "   ";

    console.log(
      `${marker}${charNid}`.padEnd(22),
      firstName.padEnd(25),
      portrait
    );
  }
  Deno.exit(0);
}

// Найти персонажа
const character = (game.characters || []).find((c: any) => {
  const charNid = c.unitData?.nid || c.characterIdea?.firstName;
  return charNid === characterNid;
});

if (!character) {
  console.error(`Персонаж не найден: ${characterNid}`);
  console.log(`\nДоступные персонажи:`);
  for (const c of game.characters || []) {
    console.log(`  - ${c.unitData?.nid || c.characterIdea?.firstName}`);
  }
  Deno.exit(1);
}

const oldPortrait = character.portraitMetadata?.originalName || "(нет)";
console.log(`Персонаж: ${characterNid}`);
console.log(`  Старый портрет: ${oldPortrait}`);
console.log(`  Новый портрет:  ${newPortraitName}`);

// Обновить portraitMetadata.originalName
character.portraitMetadata = character.portraitMetadata || {};
character.portraitMetadata.originalName = newPortraitName;

// Проверим что новый файл существует в проектах LT Maker
const projectDir = join(Deno.cwd(), "..", "lt-maker-fork");
let found = false;
try {
  for await (const entry of Deno.readDir(projectDir)) {
    if (!entry.isDirectory || !entry.name.endsWith(".ltproj")) continue;
    const candidate = join(projectDir, entry.name, "resources", "portraits", `${newPortraitName}.png`);
    try {
      await Deno.stat(candidate);
      console.log(`  ✅ Файл найден: ${candidate}`);
      found = true;
      break;
    } catch {}
  }
} catch {}

if (!found) {
  // Поищем в общей папке
  const sharedPath = join(Deno.cwd(), "assets", "portraits", `${newPortraitName}.png`);
  try {
    await Deno.stat(sharedPath);
    console.log(`  ✅ Файл найден: ${sharedPath}`);
    found = true;
  } catch {
    console.log(`  ⚠️  Файл ${newPortraitName}.png не найден ни в одном месте!`);
    console.log(`     Продолжаем обновление БД, но портрет будет 404.`);
  }
}

// Сохранить обратно в БД
const newDataJson = JSON.stringify(game);
db.query("UPDATE games SET data = ? WHERE nid = ?", [newDataJson, nid]);

console.log(`\n✅ Готово! Перезагрузите страницу (Ctrl+Shift+R) чтобы увидеть изменения.`);
console.log(`\nКоманда для сброса кэша браузера: Ctrl+Shift+R`);

db.close();