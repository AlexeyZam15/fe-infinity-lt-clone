import { useState } from "react";
import {
  X,
  User,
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
  Palette,
  Wand2,
  Copy,
  Check,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  Character,
  DeadCharacterRecord,
  ClassInfo,
  AppearanceDossier,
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
  // Сгенерированные имя/описание фракции (из chapters[].enemyFaction)
  factionName?: string;
  factionDesc?: string;
  // 🆕 AI-досье внешности + генерация
  appearanceDossier?: AppearanceDossier;
  appearanceDossierTranslated?: Partial<AppearanceDossier>;
  onGenerateAppearance?: (force?: boolean) => Promise<void>;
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
  factionName,
  factionDesc,
  appearanceDossier,
  appearanceDossierTranslated,
  onGenerateAppearance,
}: CharacterDetailModalProps) {
  const { characterIdea, unitData, portraitMetadata } = character;
  // 🆕 Display-only перевод лора (канон characterIdea остаётся английским)
  const ideaT = character.characterIdea_translated;
  // Карточка показывает ТОЛЬКО сгенерированную информацию (characterIdea +
  // unitData). Метаданные портрета (species/skin/hair/eyes/clothing/...) НЕ
  // отображаются — арт может не совпадать с лором персонажа. portraitMetadata
  // используется только функционально: подсветка CURRENT в пикере замены.
  const name = characterIdea?.firstName || unitData?.nid || "Unknown";
  const isDead = !!deadRecord;
  const portraitUrl = getPortraitUrl(character);
  // Раса выводится только из сгенерированных текстов (не из species портрета)
  const race = inferRace(character);
  const affinity = unitData?.affinity || characterIdea?.affinity;
  const isNonCombat =
    characterIdea?.firstSeenAs === "non-playable character";
  const showStats = !isNonCombat && !!unitData?.bases;
  const weaponRanks = getUsableWeaponRanks(unitData?.wexp_gain);
  const inGameDescOriginal = unitData?.desc || characterIdea?.inGameDescription;
  const showInGameDesc = !!(ideaT?.inGameDescription || inGameDescOriginal);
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

  // 🆕 Состояние генерации досье внешности
  const [appearanceBusy, setAppearanceBusy] = useState(false);
  const [appearanceError, setAppearanceError] = useState<string | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);

  const runGenerateAppearance = async (force: boolean) => {
    if (!onGenerateAppearance) return;
    setAppearanceBusy(true);
    setAppearanceError(null);
    try {
      await onGenerateAppearance(force);
    } catch (e) {
      setAppearanceError(e instanceof Error ? e.message : String(e));
    } finally {
      setAppearanceBusy(false);
    }
  };

  // 🆕 Копируется EN-канон со спекой атласа 128×112 (лучший вариант для
  // image-генератора). Копировать можно не раскрывая спойлер промпта.
  const copyPortraitPrompt = async () => {
    if (!appearanceDossier?.portraitPrompt) return;
    try {
      await navigator.clipboard.writeText(appearanceDossier.portraitPrompt);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 1500);
    } catch {
      // clipboard недоступен — молча игнорируем
    }
  };

  const dT = appearanceDossierTranslated;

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
                  <div className="mt-1">
                    <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                      <Shield className="h-3 w-3" />
                      {factionName ?? prettifyNid(unitData.faction)}
                    </p>
                    {factionDesc && (
                      <p className="text-[10px] text-muted-foreground/80 italic mt-0.5 leading-snug">
                        {factionDesc}
                      </p>
                    )}
                  </div>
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
                      {(ideaT?.firstSeenAs || characterIdea.firstSeenAs).toUpperCase()}
                    </span>
                    {characterIdea?.role && (
                      <span className="inline-block px-2.5 py-1 text-xs font-medium rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                        {ideaT?.role || characterIdea.role}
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
                    value={ideaT?.gender || characterIdea?.gender}
                  />
                  <InfoItem
                    label="Age"
                    value={ideaT?.age || characterIdea?.age}
                  />
                  {affinity && (
                    <InfoItem label="Affinity" value={ideaT?.affinity || affinity} />
                  )}
                  {characterIdea?.classDirection && (
                    <InfoItem
                      label="Class direction"
                      value={ideaT?.classDirection || characterIdea.classDirection}
                    />
                  )}
                </InfoGrid>
                {unitData?.tags && unitData.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {unitData.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 text-[10px] rounded bg-muted text-muted-foreground border font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </Section>

              {characterIdea?.personality && (
                <Section
                  title="Personality"
                  icon={<Sparkles className="h-4 w-4" />}
                >
                  <LoreText
                    translated={ideaT?.personality}
                    original={characterIdea.personality}
                    className="text-sm text-foreground/90 leading-relaxed italic"
                  />
                </Section>
              )}

              {characterIdea?.physicalDescription && (
                <Section
                  title="Physical Description"
                  icon={<ScrollText className="h-4 w-4" />}
                >
                  <LoreText
                    translated={ideaT?.physicalDescription}
                    original={characterIdea.physicalDescription}
                    className="text-sm text-foreground/90 leading-relaxed"
                  />
                </Section>
              )}

              {/* 🆕 Подробное AI-досье внешности. Промпт по умолчанию СКРЫТ
                  спойлером (паттерн LoreText «Original (English)»); кнопка
                  Copy prompt копирует EN-канон со спекой атласа не раскрывая. */}
              <Section title="Appearance (AI)" icon={<Palette className="h-4 w-4" />}>
                {appearanceDossier ? (
                  <div className="space-y-2">
                    <DossierRow label="Summary" translated={dT?.summary} original={appearanceDossier.summary} />
                    <DossierRow label="Face" translated={dT?.face} original={appearanceDossier.face} />
                    <DossierRow label="Build" translated={dT?.build} original={appearanceDossier.build} />
                    <DossierRow label="Skin" translated={dT?.skin} original={appearanceDossier.skin} />
                    <DossierRow label="Hair" translated={dT?.hair} original={appearanceDossier.hair} />
                    <DossierRow label="Eyes" translated={dT?.eyes} original={appearanceDossier.eyes} />
                    <DossierRow label="Clothing / Armor" translated={dT?.clothing} original={appearanceDossier.clothing} />
                    <DossierRow label="Accessories" translated={dT?.accessories} original={appearanceDossier.accessories} />
                    <DossierRow label="Distinctive features" translated={dT?.distinctiveFeatures} original={appearanceDossier.distinctiveFeatures} />
                    <DossierRow label="Palette" translated={dT?.palette} original={appearanceDossier.palette} />
                    <DossierRow label="Vibe" translated={dT?.vibe} original={appearanceDossier.vibe} />

                    {/* 🆕 Спойлер промпта: свёрнут по умолчанию (без open).
                        При переоткрытии модалки компонент монтируется заново —
                        спойлер снова свёрнут. */}
                    <details className="mt-2 rounded-md border bg-background p-3">
                      <summary className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium cursor-pointer select-none hover:text-foreground">
                        Portrait prompt (EN — for image generator)
                      </summary>
                      <p className="mt-2 text-xs text-foreground/90 leading-relaxed whitespace-pre-line">
                        {appearanceDossier.portraitPrompt}
                      </p>
                    </details>

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={copyPortraitPrompt}
                        disabled={!appearanceDossier.portraitPrompt}
                        title="Copy the English portrait prompt (with the 128×112 atlas spec) for an image generator"
                      >
                        {promptCopied ? (
                          <><Check className="h-3.5 w-3.5 mr-1" /> Copied</>
                        ) : (
                          <><Copy className="h-3.5 w-3.5 mr-1" /> Copy prompt</>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={appearanceBusy || !onGenerateAppearance}
                        onClick={() => runGenerateAppearance(true)}
                      >
                        {appearanceBusy ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5 mr-1" />
                        )}
                        Regenerate
                      </Button>
                      {appearanceError && (
                        <span className="text-xs text-red-500">{appearanceError}</span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Detailed AI appearance dossier (face, build, skin, hair, eyes,
                      clothing, distinctive features, palette) plus a ready-to-use
                      portrait prompt (hidden under a spoiler, copy-ready). Generate
                      it to feed a portrait generator.
                    </p>
                    <Button
                      size="sm"
                      disabled={appearanceBusy || !onGenerateAppearance}
                      onClick={() => runGenerateAppearance(false)}
                    >
                      {appearanceBusy ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                      ) : (
                        <Wand2 className="h-3.5 w-3.5 mr-1" />
                      )}
                      Generate appearance
                    </Button>
                    {appearanceError && (
                      <p className="text-xs text-red-500">{appearanceError}</p>
                    )}
                  </div>
                )}
              </Section>

              {showInGameDesc && (
                <Section
                  title="In-Game Description"
                  icon={<Quote className="h-4 w-4" />}
                >
                  <LoreText
                    translated={ideaT?.inGameDescription}
                    original={inGameDescOriginal}
                    className="text-sm text-muted-foreground italic border-l-2 border-muted-foreground/30 pl-3"
                  />
                </Section>
              )}

              {characterIdea?.description && (
                <Section title="Description" icon={<Sparkles className="h-4 w-4" />}>
                  <LoreText
                    translated={ideaT?.description}
                    original={characterIdea.description}
                    className="text-sm text-foreground/90 leading-relaxed"
                  />
                </Section>
              )}

              {characterIdea?.backstory && (
                <Section title="Backstory" icon={<Heart className="h-4 w-4" />}>
                  <LoreText
                    translated={ideaT?.backstory}
                    original={characterIdea.backstory}
                    className="text-sm text-foreground/90 leading-relaxed italic"
                  />
                </Section>
              )}

              {characterIdea?.motivation && (
                <Section title="Motivation" icon={<Target className="h-4 w-4" />}>
                  <LoreText
                    translated={ideaT?.motivation}
                    original={characterIdea.motivation}
                    className="text-sm text-foreground/90 leading-relaxed"
                  />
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
                      {typeof classInfo.max_level === "number" && (
                        <span className="text-xs text-muted-foreground">
                          Max Lv. {classInfo.max_level}
                        </span>
                      )}
                    </div>
                    {classInfo.desc && (
                      <p className="text-xs text-muted-foreground whitespace-pre-line">
                        {classInfo.desc}
                      </p>
                    )}
                    {classInfo.promotes_from &&
                      (Array.isArray(classInfo.promotes_from)
                        ? classInfo.promotes_from.length > 0
                        : true) && (
                        <p className="text-xs text-muted-foreground">
                          Promotes from:{" "}
                          {(Array.isArray(classInfo.promotes_from)
                            ? classInfo.promotes_from
                            : [classInfo.promotes_from]
                          )
                            .map(prettifyNid)
                            .join(", ")}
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
                    capMods={unitData?.stat_cap_modifiers}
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
                  <LoreText
                    translated={ideaT?.deathQuote}
                    original={characterIdea.deathQuote}
                    quote
                    className={`text-sm italic border-l-2 pl-3 ${
                      isDead
                        ? "border-red-500/60 text-red-600 dark:text-red-400"
                        : "border-muted-foreground/30 text-muted-foreground"
                    }`}
                  />
                </Section>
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

/** 🆕 Строка досье: перевод основным текстом + английский под спойлером. */
function DossierRow({
  label,
  translated,
  original,
}: {
  label: string;
  translated?: string;
  original?: string;
}) {
  if (!original && !translated) return null;
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
        {label}
      </div>
      <LoreText
        translated={translated}
        original={original}
        className="text-sm text-foreground/90 leading-relaxed"
      />
    </div>
  );
}

/**
 * 🆕 Переведённый лор основным текстом + английский оригинал под спойлером
 * (паттерн WorldLorePanel.LoreText). Если перевода нет — показывает оригинал.
 */
function LoreText({
  translated,
  original,
  className,
  quote,
}: {
  translated?: string;
  original?: string;
  className?: string;
  quote?: boolean;
}) {
  const primary = translated || original;
  if (!primary) return null;
  const showOriginal = !!translated && !!original && translated !== original;
  const Tag = quote ? "blockquote" : "p";
  const wrap = (s: string) => (quote ? `“${s}”` : s);
  return (
    <div>
      <Tag className={className}>{wrap(primary)}</Tag>
      {showOriginal && (
        <details className="mt-1.5">
          <summary className="text-[10px] text-muted-foreground cursor-pointer select-none hover:text-foreground">
            Original (English)
          </summary>
          <Tag className={`${className ?? ""} opacity-70 mt-1`}>
            {wrap(original!)}
          </Tag>
        </details>
      )}
    </div>
  );
}

function StatsGrid({
  bases,
  growths,
  capMods,
  basesTitle,
  growthsTitle,
}: {
  bases: Record<string, number>;
  growths?: Record<string, number>;
  capMods?: Record<string, number>;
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
            {capMods && typeof capMods[k] === "number" && capMods[k] !== 0 && (
              <div
                className="text-[9px] text-amber-600 dark:text-amber-400"
                title="Stat cap modifier"
              >
                cap {capMods[k] > 0 ? `+${capMods[k]}` : capMods[k]}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}