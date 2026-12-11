import { useState } from "react";
import {
  X,
  User,
  Palette,
  Sparkles,
  Sword,
  Shield,
  Heart,
  Skull,
  Target,
  Crown,
  Users,
  BookOpen,
  Quote,
  Activity,
  ScrollText,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  Character,
  DeadCharacterRecord,
  ClassInfo,
} from "@/types/game";
import PortraitImage from "@/components/ui/portrait-image";
import PortraitPickerDialog from "./PortraitPickerDialog";
import {
  STAT_KEYS,
  getUsableWeaponRanks,
  prettifyNid,
  inferRace,
  tierLabel,
  chapterLabel,
} from "@/lib/unit-display";

interface CharacterDetailModalProps {
  character: Character;
  deadRecord?: DeadCharacterRecord;
  isProtagonist?: boolean;
  classInfo?: ClassInfo;
  onClose: () => void;
  getPortraitUrl: (character: Character) => string;
  // 🆕 Замена портрета прямо из карточки
  gameNid: string;
  directory: string;
  onPortraitChanged: () => void;
}

export default function CharacterDetailModal({
  character,
  deadRecord,
  isProtagonist,
  classInfo,
  onClose,
  getPortraitUrl,
  gameNid,
  directory,
  onPortraitChanged,
}: CharacterDetailModalProps) {
  const { characterIdea, unitData, portraitMetadata } = character;
  const name = characterIdea?.firstName || unitData?.nid || "Unknown";
  const isDead = !!deadRecord;
  const portraitUrl = getPortraitUrl(character);
  const race = inferRace(character);
  const affinity = unitData?.affinity || characterIdea?.affinity;
  const isNonCombat =
    characterIdea?.firstSeenAs === "non-playable character";
  const showStats = !isNonCombat && !!unitData?.bases;
  const weaponRanks = getUsableWeaponRanks(unitData?.wexp_gain);
  const inGameDesc = unitData?.desc || characterIdea?.inGameDescription;
  const allSkills = [
    ...(unitData?.starting_skills ?? []),
    ...(unitData?.learned_skills ?? []),
  ];

  // 🆕 Пикер портрета (открывается по ховер-кнопке поверх изображения)
  const [pickerOpen, setPickerOpen] = useState(false);
  const unitNid = unitData?.nid || characterIdea?.firstName || "";
  // Текущий портрет в терминах библиотеки: originalName гидратированной меты
  // (для сгенерированных персонажей portrait_nid = nid юнита, а не имя файла
  // библиотеки — подсветка CURRENT в пикере работает именно по originalName)
  const currentPortraitNid =
    portraitMetadata?.originalName || unitData?.portrait_nid;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
      >
        <div
          className="relative bg-card rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border animate-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="icon"
            className="absolute top-3 right-3 h-8 w-8 z-10 bg-background/80 hover:bg-background"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>

          <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6 p-6">
            {/* Левая колонка: портрет */}
            <div className="flex flex-col items-center">
              <div
                className={`group relative w-full max-w-[280px] rounded-lg overflow-hidden border-2 shadow-lg bg-muted ${
                  isDead ? "grayscale" : ""
                } ${
                  isProtagonist
                    ? "border-yellow-500 ring-4 ring-yellow-500/30"
                    : ""
                }`}
              >
                <PortraitImage
                  url={portraitUrl}
                  alt={name}
                  containerClassName="w-full"
                  className="w-full"
                />
                {isProtagonist && !isDead && (
                  <div className="absolute top-2 left-2 bg-yellow-500 text-white rounded-full p-1.5 shadow-lg">
                    <Crown className="h-5 w-5" />
                  </div>
                )}
                {isDead && (
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                    <div className="flex flex-col items-center">
                      <Skull className="h-12 w-12 text-red-400 mb-2" />
                      <span className="text-sm font-bold text-white bg-red-600 px-3 py-1 rounded uppercase tracking-wider">
                        Fallen
                      </span>
                    </div>
                  </div>
                )}
                {/* 🆕 Ховер-оверлей: замена портрета (поверх всех бейджей) */}
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  title="Replace portrait"
                  className="absolute inset-0 z-20 flex items-end justify-center bg-gradient-to-t from-black/60 via-black/10 to-transparent opacity-0 transition-opacity duration-150 hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
                >
                  <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-lg">
                    <RefreshCw className="h-3.5 w-3.5" />
                    Replace portrait
                  </span>
                </button>
              </div>

              <div className="mt-4 text-center w-full">
                {isProtagonist && (
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 rounded text-xs font-semibold mb-2">
                    <Crown className="h-3 w-3" />
                    PROTAGONIST / LORD
                  </div>
                )}
                <h2 className="text-2xl font-bold">{name}</h2>
                {characterIdea?.fullName &&
                  characterIdea.fullName !== name && (
                    <p className="text-xs text-muted-foreground italic mt-0.5">
                      {characterIdea.fullName}
                    </p>
                  )}
                {unitData?.klass && (
                  <p className="text-sm text-muted-foreground flex items-center justify-center gap-1 mt-1">
                    <Sword className="h-3 w-3" />
                    {classInfo?.name ?? unitData.klass}
                    {unitData.level !== undefined &&
                      unitData.level !== null && (
                        <span className="text-xs">(Lv. {unitData.level})</span>
                      )}
                  </p>
                )}
                {unitData?.faction && (
                  <p className="text-xs text-muted-foreground flex items-center justify-center gap-1 mt-1">
                    <Shield className="h-3 w-3" />
                    {unitData.faction}
                  </p>
                )}
                {character.introducedInChapter !== undefined && (
                  <p className="text-[10px] text-muted-foreground mt-2">
                    Introduced in {chapterLabel(character.introducedInChapter)}
                  </p>
                )}
              </div>
            </div>

            {/* Правая колонка: детали */}
            <div className="space-y-4 min-w-0">
              {isDead && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-md">
                  <div className="flex items-start gap-2">
                    <Skull className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-red-500">
                        {deadRecord?.chapter !== undefined
                          ? `Fallen in Chapter ${deadRecord.chapter}`
                          : "Fallen in battle"}
                      </p>
                      {deadRecord?.cause && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {deadRecord.cause}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {characterIdea?.firstSeenAs && (
                <Section title="Role" icon={<Users className="h-4 w-4" />}>
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`inline-block px-2.5 py-1 text-xs font-medium rounded-full ${
                        characterIdea.firstSeenAs === "ally"
                          ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30"
                          : characterIdea.firstSeenAs === "boss"
                          ? "bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30"
                          : characterIdea.firstSeenAs === "enemy non-boss"
                          ? "bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30"
                          : "bg-green-500/15 text-green-700 dark:text-green-300 border border-green-500/30"
                      }`}
                    >
                      {characterIdea.firstSeenAs.toUpperCase()}
                    </span>
                    {characterIdea?.role && (
                      <span className="inline-block px-2.5 py-1 text-xs font-medium rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                        {characterIdea.role}
                      </span>
                    )}
                    {unitData?.tags?.includes("Boss") && (
                      <span className="inline-block px-2.5 py-1 text-xs font-bold rounded-full bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30">
                        BOSS
                      </span>
                    )}
                  </div>
                </Section>
              )}

              <Section title="Character" icon={<User className="h-4 w-4" />}>
                <InfoGrid>
                  {race && <InfoItem label="Race" value={race} />}
                  <InfoItem
                    label="Gender"
                    value={portraitMetadata?.gender || characterIdea?.gender}
                  />
                  <InfoItem
                    label="Age"
                    value={portraitMetadata?.age || characterIdea?.age}
                  />
                  {affinity && <InfoItem label="Affinity" value={affinity} />}
                  {portraitMetadata?.skinColor && (
                    <InfoItem label="Skin" value={portraitMetadata.skinColor} />
                  )}
                  {characterIdea?.classDirection && (
                    <InfoItem
                      label="Class direction"
                      value={characterIdea.classDirection}
                    />
                  )}
                </InfoGrid>
              </Section>

              {characterIdea?.personality && (
                <Section
                  title="Personality"
                  icon={<Sparkles className="h-4 w-4" />}
                >
                  <p className="text-sm text-foreground/90 leading-relaxed italic">
                    {characterIdea.personality}
                  </p>
                </Section>
              )}

              {portraitMetadata && (
                <Section title="Appearance" icon={<Palette className="h-4 w-4" />}>
                  <InfoGrid>
                    {portraitMetadata.vibe && (
                      <InfoItem label="Vibe" value={portraitMetadata.vibe} highlight />
                    )}
                    {portraitMetadata.hairColor && (
                      <InfoItem label="Hair" value={portraitMetadata.hairColor} />
                    )}
                    {portraitMetadata.eyeColor && (
                      <InfoItem label="Eyes" value={portraitMetadata.eyeColor} />
                    )}
                    {portraitMetadata.clothing && (
                      <InfoItem
                        label="Clothing"
                        value={portraitMetadata.clothing}
                        highlight
                      />
                    )}
                    {portraitMetadata.headgear && (
                      <InfoItem label="Headgear" value={portraitMetadata.headgear} />
                    )}
                    {portraitMetadata.facialHair && (
                      <InfoItem label="Facial hair" value={portraitMetadata.facialHair} />
                    )}
                    {portraitMetadata.accessories && (
                      <InfoItem
                        label="Accessories"
                        value={portraitMetadata.accessories}
                      />
                    )}
                    {portraitMetadata.distinctiveFeatures && (
                      <InfoItem
                        label="Distinctive features"
                        value={portraitMetadata.distinctiveFeatures}
                        highlight
                      />
                    )}
                  </InfoGrid>
                </Section>
              )}

              {characterIdea?.physicalDescription && (
                <Section
                  title="Physical Description"
                  icon={<ScrollText className="h-4 w-4" />}
                >
                  <p className="text-sm text-foreground/90 leading-relaxed">
                    {characterIdea.physicalDescription}
                  </p>
                </Section>
              )}

              {inGameDesc && (
                <Section
                  title="In-Game Description"
                  icon={<Quote className="h-4 w-4" />}
                >
                  <p className="text-sm text-muted-foreground italic border-l-2 border-muted-foreground/30 pl-3">
                    {inGameDesc}
                  </p>
                </Section>
              )}

              {characterIdea?.description && (
                <Section title="Description" icon={<Sparkles className="h-4 w-4" />}>
                  <p className="text-sm text-foreground/90 leading-relaxed">
                    {characterIdea.description}
                  </p>
                </Section>
              )}

              {characterIdea?.backstory && (
                <Section title="Backstory" icon={<Heart className="h-4 w-4" />}>
                  <p className="text-sm text-foreground/90 leading-relaxed italic">
                    {characterIdea.backstory}
                  </p>
                </Section>
              )}

              {characterIdea?.motivation && (
                <Section title="Motivation" icon={<Target className="h-4 w-4" />}>
                  <p className="text-sm text-foreground/90 leading-relaxed">
                    {characterIdea.motivation}
                  </p>
                </Section>
              )}

              {classInfo && (
                <Section title="Class" icon={<BookOpen className="h-4 w-4" />}>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold">
                        {classInfo.name}
                      </span>
                      {tierLabel(classInfo.tier) && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                          {tierLabel(classInfo.tier)}
                        </span>
                      )}
                      {classInfo.movement_group && (
                        <span className="text-xs text-muted-foreground">
                          {classInfo.movement_group}
                        </span>
                      )}
                    </div>
                    {classInfo.desc && (
                      <p className="text-xs text-muted-foreground whitespace-pre-line">
                        {classInfo.desc}
                      </p>
                    )}
                    {classInfo.turns_into && classInfo.turns_into.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Promotes to:{" "}
                        {classInfo.turns_into.map(prettifyNid).join(", ")}
                      </p>
                    )}
                    {classInfo.learned_skills &&
                      classInfo.learned_skills.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {classInfo.learned_skills.map(([lvl, skill], i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 text-xs bg-purple-500/10 text-purple-700 dark:text-purple-300 rounded border border-purple-500/20"
                            >
                              Lv{lvl} {prettifyNid(skill)}
                            </span>
                          ))}
                        </div>
                      )}
                  </div>
                </Section>
              )}

              {showStats && (
                <Section title="Stats" icon={<Activity className="h-4 w-4" />}>
                  <StatsGrid
                    bases={unitData!.bases!}
                    growths={unitData?.growths}
                    basesTitle="Base stats"
                    growthsTitle="Growth rates"
                  />
                </Section>
              )}

              {weaponRanks.length > 0 && (
                <Section
                  title="Weapon Proficiency"
                  icon={<Sword className="h-4 w-4" />}
                >
                  <div className="flex flex-wrap gap-1.5">
                    {weaponRanks.map(({ weapon, rank }) => (
                      <span
                        key={weapon}
                        className="px-2 py-0.5 text-xs rounded border bg-background font-medium"
                      >
                        {weapon}{" "}
                        <span className="font-bold text-primary">{rank}</span>
                      </span>
                    ))}
                  </div>
                </Section>
              )}

              {(allSkills.length > 0 || unitData?.starting_items?.length) && (
                <Section title="Combat" icon={<Sword className="h-4 w-4" />}>
                  {allSkills.length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs font-medium text-muted-foreground mb-1.5">
                        Skills
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {allSkills.map((skill, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 text-xs bg-purple-500/10 text-purple-700 dark:text-purple-300 rounded border border-purple-500/20"
                          >
                            {prettifyNid(skill)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {unitData?.starting_items &&
                    unitData.starting_items.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1.5">
                          Starting Items
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {unitData.starting_items.map(([itemName, droppable], i) => (
                            <span
                              key={i}
                              className={`px-2 py-0.5 text-xs rounded border ${
                                droppable
                                  ? "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/20"
                                  : "bg-gray-500/10 text-gray-600 dark:text-gray-400 border-gray-500/20"
                              }`}
                            >
                              {prettifyNid(itemName)} {droppable && "(drop)"}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                </Section>
              )}

              {characterIdea?.deathQuote && (
                <Section title="Death Quote" icon={<Quote className="h-4 w-4" />}>
                  <blockquote
                    className={`text-sm italic border-l-2 pl-3 ${
                      isDead
                        ? "border-red-500/60 text-red-600 dark:text-red-400"
                        : "border-muted-foreground/30 text-muted-foreground"
                    }`}
                  >
                    “{characterIdea.deathQuote}”
                  </blockquote>
                </Section>
              )}

              {portraitMetadata?.originalName && (
                <div className="pt-3 border-t text-xs text-muted-foreground">
                  Portrait file:{" "}
                  <code className="text-[10px] bg-muted px-1.5 py-0.5 rounded">
                    {portraitMetadata.originalName}.png
                  </code>
                  <div className="mt-1 text-[10px] italic opacity-70">
                    (Using unit name: {characterIdea?.firstName || unitData?.nid})
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 🆕 Пикер портрета — вне кликабельного backdrop'а модалки,
          чтобы клики внутри пикера не закрывали карточку персонажа */}
      <PortraitPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        unitNid={unitNid}
        unitName={name}
        gameNid={gameNid}
        directory={directory}
        currentPortraitNid={currentPortraitNid}
        onAssigned={() => onPortraitChanged()}
      />
    </>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold flex items-center gap-1.5 text-foreground/90 border-b pb-1">
        {icon}
        {title}
      </h3>
      <div>{children}</div>
    </div>
  );
}

function InfoGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-2">{children}</div>;
}

function InfoItem({
  label,
  value,
  highlight,
}: {
  label: string;
  value?: string;
  highlight?: boolean;
}) {
  if (!value) return null;
  return (
    <div className={highlight ? "col-span-2" : ""}>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
        {label}
      </div>
      <div
        className={`text-sm ${
          highlight ? "italic text-foreground/90" : "text-foreground/90"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function StatsGrid({
  bases,
  growths,
  basesTitle,
  growthsTitle,
}: {
  bases: Record<string, number>;
  growths?: Record<string, number>;
  basesTitle: string;
  growthsTitle: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] uppercase tracking-wide text-muted-foreground font-medium mb-1.5">
        <span>{basesTitle}</span>
        {growths && <span>{growthsTitle} (%)</span>}
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {STAT_KEYS.filter((k) => typeof bases[k] === "number").map((k) => (
          <div
            key={k}
            className="rounded border bg-background px-1.5 py-1 text-center"
          >
            <div className="text-[9px] uppercase text-muted-foreground font-medium">
              {k}
            </div>
            <div className="text-sm font-bold">{bases[k]}</div>
            {growths && typeof growths[k] === "number" && (
              <div className="text-[9px] text-muted-foreground">
                {growths[k]}%
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}