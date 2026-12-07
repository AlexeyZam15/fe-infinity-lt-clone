import { useState, useMemo } from "react";
import {
  Users,
  Search,
  Skull,
  Crown,
  Sword,
  Shield,
  Heart,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  Character,
  DeadCharacterRecord,
  Chapter,
  Game,
} from "@/types/game";
import CharacterDetailModal from "./CharacterDetailModal";
import PortraitImage from "@/components/ui/portrait-image";

interface CharactersPanelProps {
  characters: Character[];
  deadCharacters?: DeadCharacterRecord[];
  chapters: Chapter[];
  game: Game;
}

type GenderFilter = "all" | "male" | "female";
type RoleGroup = "protagonist" | "ally" | "npc" | "enemy" | "fallen";

/**
 * Формирует URL портрета так же, как LT Maker / Lex Talionis.
 *
 * Логика приоритета (как в игровом движке):
 *   1. unitData.portrait_nid — то что записано в units.json (актуальное,
 *      пользователь мог переназначить портрет в редакторе)
 *   2. characterIdea.firstName — fallback по имени персонажа
 *   3. portraitMetadata.originalName — fallback из БД (старое имя от AI)
 *   4. unitData.nid — последний fallback
 *
 * Также передаём unitNid как query-параметр, чтобы сервер мог прочитать
 * units.json и найти РЕАЛЬНОЕ имя файла портрета, если на клиенте его нет.
 */
function createGetPortraitUrl(sessionVersion: number) {
  return function getPortraitUrl(character: Character): string {
    const unitNid =
      character.unitData?.nid || character.characterIdea?.firstName || "";

    // Имя портрета по приоритету (совпадает с логикой игрового движка)
    const portraitName =
      character.unitData?.portrait_nid ||
      character.characterIdea?.firstName ||
      character.portraitMetadata?.originalName ||
      character.unitData?.nid ||
      "Unknown";

    const isFileProtocol =
      typeof window !== "undefined" && window.location.protocol === "file:";
    const base = isFileProtocol ? "http://localhost:8000" : "";
    const encodedName = encodeURIComponent(portraitName);
    const encodedUnitNid = encodeURIComponent(unitNid);
    return `${base}/portraits/${encodedName}.png?unitNid=${encodedUnitNid}&v=${sessionVersion}`;
  };
}

/** Находит nid юнита */
function getUnitNid(c: Character): string {
  return c.unitData?.nid || c.characterIdea?.firstName || "";
}

/**
 * Дедупликация: убираем дубликаты персонажей по nid.
 * Сервер иногда возвращает дубли (баг в агрегации между главами).
 * Берём первое вхождение.
 */
function deduplicateCharacters(characters: Character[]): Character[] {
  const seen = new Set<string>();
  return characters.filter((c) => {
    const nid = getUnitNid(c);
    if (!nid || seen.has(nid)) return false;
    seen.add(nid);
    return true;
  });
}

/**
 * Умное определение протагониста с каскадом fallback'ов:
 * 1. level.party из последней главы — но только если реально есть в массиве
 *    (старые игры могут содержать захардкоженное "Eirika")
 * 2. Первый "ally" среди newCharacters первой главы (пролог)
 * 3. Первый "ally" среди всех персонажей
 * 4. Первый из initialGameIdea.characterIdeas
 * 5. Крайний fallback — самый первый персонаж
 */
function detectProtagonistNid(
  characters: Character[],
  chapters: Chapter[],
  game: Game
): string | null {
  if (characters.length === 0) return null;
  const characterNids = new Set(characters.map(getUnitNid));

  if (chapters.length > 0) {
    const lastChapter = chapters[chapters.length - 1];
    const partyNid = lastChapter?.level?.party;
    if (partyNid && characterNids.has(partyNid)) {
      return partyNid;
    }

    const firstChapter = chapters[0];
    const firstAlly = firstChapter?.newCharacters?.find(
      (c) => c.characterIdea?.firstSeenAs === "ally"
    );
    if (firstAlly) {
      const nid = getUnitNid(firstAlly);
      if (characterNids.has(nid)) return nid;
    }
  }

  const firstAllyAnywhere = characters.find(
    (c) => c.characterIdea?.firstSeenAs === "ally"
  );
  if (firstAllyAnywhere) return getUnitNid(firstAllyAnywhere);

  const initialIdea = game.initialGameIdea;
  if (initialIdea?.characterIdeas?.[0]?.firstName) {
    const nid = initialIdea.characterIdeas[0].firstName;
    if (characterNids.has(nid)) return nid;
  }

  return getUnitNid(characters[0]);
}

function getRoleGroup(
  c: Character,
  protagonistNid: string | null,
  deadNids: Set<string>
): RoleGroup {
  const nid = getUnitNid(c);
  if (deadNids.has(nid)) return "fallen";
  if (protagonistNid && nid === protagonistNid) return "protagonist";
  const role = c.characterIdea?.firstSeenAs;
  if (role === "ally") return "ally";
  if (role === "allied NPC" || role === "non-playable character") return "npc";
  return "enemy";
}

interface GroupedCharacters {
  protagonist: Character[];
  ally: Character[];
  npc: Character[];
  enemy: Character[];
  fallen: Character[];
}

export default function CharactersPanel({
  characters,
  deadCharacters = [],
  chapters,
  game,
}: CharactersPanelProps) {
  // Версия сессии для кэш-бастинга.
  // Генерируется один раз при монтировании. При каждом F5/hard-refresh
  // URL портретов меняется, и браузер запрашивает свежие файлы с сервера.
  const [sessionVersion] = useState(() => Date.now());
  const getPortraitUrl = useMemo(
    () => createGetPortraitUrl(sessionVersion),
    [sessionVersion]
  );

  const uniqueCharacters = useMemo(
    () => deduplicateCharacters(characters),
    [characters]
  );

  const [selectedCharacter, setSelectedCharacter] = useState<Character | null>(
    null
  );
  const [genderFilter, setGenderFilter] = useState<GenderFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const protagonistNid = useMemo(
    () => detectProtagonistNid(uniqueCharacters, chapters, game),
    [uniqueCharacters, chapters, game]
  );

  const deadNids = useMemo(
    () => new Set(deadCharacters.map((d) => d.characterNid)),
    [deadCharacters]
  );

  const grouped = useMemo<GroupedCharacters>(() => {
    const result: GroupedCharacters = {
      protagonist: [],
      ally: [],
      npc: [],
      enemy: [],
      fallen: [],
    };

    for (const c of uniqueCharacters) {
      const matchesGender =
        genderFilter === "all" ||
        c.portraitMetadata?.gender === genderFilter ||
        c.characterIdea?.gender === genderFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        c.characterIdea?.firstName?.toLowerCase().includes(q) ||
        c.characterIdea?.personality?.toLowerCase().includes(q) ||
        c.portraitMetadata?.vibe?.toLowerCase().includes(q) ||
        c.portraitMetadata?.clothing?.toLowerCase().includes(q) ||
        c.unitData?.klass?.toLowerCase().includes(q) ||
        c.unitData?.faction?.toLowerCase().includes(q) ||
        c.characterIdea?.firstSeenAs?.toLowerCase().includes(q);

      if (!matchesGender || !matchesSearch) continue;

      const group = getRoleGroup(c, protagonistNid, deadNids);
      result[group].push(c);
    }

    return result;
  }, [uniqueCharacters, genderFilter, searchQuery, protagonistNid, deadNids]);

  const selectedDeadRecord = useMemo(() => {
    if (!selectedCharacter) return undefined;
    const nid = getUnitNid(selectedCharacter);
    return deadCharacters.find((d) => d.characterNid === nid);
  }, [selectedCharacter, deadCharacters]);

  const selectedIsProtagonist = useMemo(() => {
    if (!selectedCharacter || !protagonistNid) return false;
    return getUnitNid(selectedCharacter) === protagonistNid;
  }, [selectedCharacter, protagonistNid]);

  if (!uniqueCharacters || uniqueCharacters.length === 0) {
    return (
      <div className="p-8 bg-card rounded-lg border shadow-sm text-center text-muted-foreground">
        <Users className="h-10 w-10 mx-auto mb-3 opacity-40" />
        <p className="font-medium">No characters yet</p>
        <p className="text-sm mt-1">
          Generate the first chapter to see your characters here.
        </p>
      </div>
    );
  }

  const totalCount = uniqueCharacters.length;

  return (
    <>
      <div className="space-y-4 p-4 bg-card rounded-lg border shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-3">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <Users className="h-5 w-5" />
            Characters
            <span className="text-sm font-normal text-muted-foreground">
              ({totalCount} total
              {protagonistNid && (
                <>
                  {" · "}
                  <span className="text-yellow-500 inline-flex items-center gap-0.5">
                    <Crown className="h-3 w-3" />
                    Lord
                  </span>
                </>
              )}
              {deadNids.size > 0 && (
                <>
                  {" · "}
                  <span className="text-red-500 inline-flex items-center gap-0.5">
                    <Skull className="h-3 w-3" />
                    {deadNids.size} fallen
                  </span>
                </>
              )}
              )
            </span>
          </h3>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8 w-44 text-sm"
              />
            </div>
            <div className="flex gap-1">
              {(["all", "male", "female"] as GenderFilter[]).map((g) => (
                <Button
                  key={g}
                  size="sm"
                  variant={genderFilter === g ? "default" : "outline"}
                  onClick={() => setGenderFilter(g)}
                  className="h-8 px-3 text-xs capitalize"
                >
                  {g}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {grouped.protagonist.length > 0 && (
            <RoleSection
              title="Protagonist"
              icon={<Crown className="h-4 w-4" />}
              colorClass="text-yellow-500 border-yellow-500/30 bg-yellow-500/5"
              description="The Lord — if they fall, the battle is lost"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {grouped.protagonist.map((c) => (
                  <CharacterCard
                    key={getUnitNid(c)}
                    character={c}
                    variant="protagonist"
                    onClick={() => setSelectedCharacter(c)}
                    getPortraitUrl={getPortraitUrl}
                  />
                ))}
              </div>
            </RoleSection>
          )}

          {grouped.ally.length > 0 && (
            <RoleSection
              title="Main Party"
              icon={<Sword className="h-4 w-4" />}
              colorClass="text-blue-500 border-blue-500/30 bg-blue-500/5"
              description="Playable allies — blue units fighting alongside you"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {grouped.ally.map((c) => (
                  <CharacterCard
                    key={getUnitNid(c)}
                    character={c}
                    variant="ally"
                    onClick={() => setSelectedCharacter(c)}
                    getPortraitUrl={getPortraitUrl}
                  />
                ))}
              </div>
            </RoleSection>
          )}

          {grouped.npc.length > 0 && (
            <RoleSection
              title="Allies & NPCs"
              icon={<Heart className="h-4 w-4" />}
              colorClass="text-green-500 border-green-500/30 bg-green-500/5"
              description="Allied NPCs and non-combat characters"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {grouped.npc.map((c) => (
                  <CharacterCard
                    key={getUnitNid(c)}
                    character={c}
                    variant="npc"
                    onClick={() => setSelectedCharacter(c)}
                    getPortraitUrl={getPortraitUrl}
                  />
                ))}
              </div>
            </RoleSection>
          )}

          {grouped.enemy.length > 0 && (
            <RoleSection
              title="Enemies & Bosses"
              icon={<Shield className="h-4 w-4" />}
              colorClass="text-red-500 border-red-500/30 bg-red-500/5"
              description="Hostile forces and chapter bosses"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {grouped.enemy.map((c) => (
                  <CharacterCard
                    key={getUnitNid(c)}
                    character={c}
                    variant="enemy"
                    onClick={() => setSelectedCharacter(c)}
                    getPortraitUrl={getPortraitUrl}
                  />
                ))}
              </div>
            </RoleSection>
          )}

          {grouped.fallen.length > 0 && (
            <RoleSection
              title="Fallen"
              icon={<Skull className="h-4 w-4" />}
              colorClass="text-gray-500 border-gray-500/30 bg-gray-500/5"
              description="Characters who perished in battle"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {grouped.fallen.map((c) => (
                  <CharacterCard
                    key={getUnitNid(c)}
                    character={c}
                    variant="fallen"
                    onClick={() => setSelectedCharacter(c)}
                    getPortraitUrl={getPortraitUrl}
                  />
                ))}
              </div>
            </RoleSection>
          )}
        </div>

        {Object.values(grouped).every((g) => g.length === 0) && (
          <p className="text-center text-muted-foreground py-8 text-sm">
            No characters match your filters.
          </p>
        )}
      </div>

      {selectedCharacter && (
        <CharacterDetailModal
          character={selectedCharacter}
          deadRecord={selectedDeadRecord}
          isProtagonist={selectedIsProtagonist}
          onClose={() => setSelectedCharacter(null)}
          getPortraitUrl={getPortraitUrl}
        />
      )}
    </>
  );
}

function RoleSection({
  title,
  icon,
  colorClass,
  description,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  colorClass: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-lg border p-3 ${colorClass}`}>
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-current/10">
        {icon}
        <div>
          <h4 className="font-semibold text-sm">{title}</h4>
          <p className="text-xs opacity-70">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

type CardVariant = "protagonist" | "ally" | "npc" | "enemy" | "fallen";

function CharacterCard({
  character,
  variant,
  onClick,
  getPortraitUrl,
}: {
  character: Character;
  variant: CardVariant;
  onClick: () => void;
  getPortraitUrl: (character: Character) => string;
}) {
  const name =
    character.characterIdea?.firstName || character.unitData?.nid || "Unknown";
  const klass = character.unitData?.klass;
  const gender =
    character.portraitMetadata?.gender || character.characterIdea?.gender;
  const isProtagonist = variant === "protagonist";

  const borderColors: Record<CardVariant, string> = {
    protagonist: "ring-yellow-500/60 hover:ring-yellow-500",
    ally: "ring-blue-500/30 hover:ring-blue-500/60",
    npc: "ring-green-500/30 hover:ring-green-500/60",
    enemy: "ring-red-500/30 hover:ring-red-500/60",
    fallen: "ring-gray-500/30 hover:ring-gray-500/60",
  };

  const portraitUrl = getPortraitUrl(character);

  return (
    <button
      onClick={onClick}
      className={`group relative flex flex-col items-center p-3 rounded-lg border bg-background hover:bg-accent/50 hover:shadow-md transition-all cursor-pointer text-left ring-2 ${borderColors[variant]}`}
    >
      {isProtagonist && (
        <div className="absolute -top-2 -right-2 z-10 bg-yellow-500 text-white rounded-full p-1 shadow-lg">
          <Crown className="h-3 w-3" />
        </div>
      )}

      <div className="relative w-full aspect-square rounded-md overflow-hidden mb-2 bg-muted ring-1 ring-border">
        <PortraitImage
          url={portraitUrl}
          alt={name}
          containerClassName="w-full h-full group-hover:scale-105 transition-transform"
          className="transition-transform"
        />
      </div>

      <div className="w-full min-w-0">
        <div
          className={`font-semibold text-sm truncate ${
            isProtagonist ? "text-yellow-600 dark:text-yellow-400" : ""
          }`}
        >
          {name}
        </div>
        {klass && (
          <div className="text-xs text-muted-foreground truncate">{klass}</div>
        )}
        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
          {gender && (
            <span
              className={`inline-block text-[10px] px-1.5 py-0.5 rounded capitalize font-medium ${
                gender === "male"
                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                  : "bg-pink-500/10 text-pink-600 dark:text-pink-400"
              }`}
            >
              {gender}
            </span>
          )}
          {variant === "enemy" &&
            character.characterIdea?.firstSeenAs === "boss" && (
              <span className="inline-block text-[10px] px-1.5 py-0.5 rounded font-bold bg-red-500/20 text-red-600 dark:text-red-400">
                BOSS
              </span>
            )}
        </div>
      </div>
    </button>
  );
}