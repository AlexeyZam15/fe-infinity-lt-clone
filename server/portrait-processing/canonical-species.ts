// ============================================================================
// 🆕 Канонический ключ вида портрета.
//
// Зачем: в библиотеке один и тот же вид жил под несколькими строками —
// legacy "orc", досье-ролл "Ork", подвид "Ork (Warboss)", явный "human" после
// бэкапилла и пустой species у старых записей. В фильтре менеджера это давало
// дубли ("human (no species)" + "human", "orc" + "Ork" + "Ork (Warboss)").
//
// Правила (детерминированные, без LLM):
//   • trim + lowercase + схлопывание пробелов;
//   • скобки-подвиды и хвосты после запятой/точки с запятой отбрасываются
//     ("Ork (Warboss)" → "ork", "skeleton (undead knight)" → "skeleton");
//   • таблица алиасов сворачивает орфографию и подвиды в один ключ
//     (ork/orcs/orc → "orc", gretchin/gretchen → "grot", …);
//   • пустая строка / human-синонимы → "human" (вид по умолчанию).
//
// Используется и сервером (запись species), и клиентом (группировка фильтра),
// поэтому список видов и матчинг фильтра совпадают с тем, что лежит в JSON.
// ============================================================================

const SPECIES_ALIASES: Record<string, string> = {
  // орки / орки-подвиды
  ork: "orc",
  orks: "orc",
  orc: "orc",
  orcs: "orc",
  "ork boy": "orc",
  "ork nob": "orc",
  "ork warboss": "orc",
  "orc warboss": "orc",
  // гроты / гоблины
  gretchin: "grot",
  gretchen: "grot",
  grot: "grot",
  grots: "grot",
  goblin: "goblin",
  goblins: "goblin",
  hobgoblin: "hobgoblin",
  // люди
  human: "human",
  humankind: "human",
  mortal: "human",
  person: "human",
  man: "human",
  woman: "human",
  // эльфы / гномы
  elf: "elf",
  elves: "elf",
  "dark elf": "elf",
  "high elf": "elf",
  "wood elf": "elf",
  dwarf: "dwarf",
  dwarves: "dwarf",
  // нежить
  skeleton: "skeleton",
  undead: "skeleton",
  "undead knight": "skeleton",
  // прочие частые
  lizardman: "lizardman",
  lizardmen: "lizardman",
  beastkin: "beastkin",
  beastman: "beastkin",
  demon: "demon",
  daemon: "demon",
};

/** Канонический ключ вида; пустая строка = "human". */
export function canonicalSpecies(raw?: string | null): string {
  const s = (raw ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!s) return "human";
  const base = s
    .replace(/\(.*?\)/g, "")
    .replace(/[,;].*$/, "")
    .trim()
    .replace(/\s+/g, " ");
  // ⚠️ `??` и `||` нельзя смешивать без скобок (parse error) — группируем фоллбэк.
  return SPECIES_ALIASES[s] ?? SPECIES_ALIASES[base] ?? (base || "human");
}

/** Человек-синонимы / пустота → true (для нормализации ответов LLM). */
export function isHumanSpecies(raw?: string | null): boolean {
  return canonicalSpecies(raw) === "human";
}