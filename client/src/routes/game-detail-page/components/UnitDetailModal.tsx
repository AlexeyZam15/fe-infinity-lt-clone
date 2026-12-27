import { useState } from "react";
import {
  X,
  Sword,
  Shield,
  Users,
  BookOpen,
  Activity,
  ScrollText,
  Target,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ClassInfo, UnitData } from "@/types/game";
import PortraitImage from "@/components/ui/portrait-image";
import {
  STAT_KEYS,
  getUsableWeaponRanks,
  prettifyNid,
  levelRangeLabel,
  chapterLabel,
  tierLabel,
  teamLabel,
} from "@/lib/unit-display";

interface UnitDetailModalProps {
  onClose: () => void;
  title: string;
  subtitle?: string;
  portraitUrl: string;
  team: string;
  klass?: string;
  classInfo?: ClassInfo;
  factionName?: string;
  factionDesc?: string;
  count: number;
  levels: number[];
  chapters: number[];
  items: [string, boolean][];
  ais?: string[];
  /** Для именованных юнитов — реальные данные из units.json */
  unitData?: UnitData;
}

/**
 * Модалка юнита без полного профиля персонажа:
 *  - дженерики (группа одинаковых: класс+фракция+команда, ×N)
 *  - именованные юниты уровня, которых нет в game.characters
 *
 * Для дженериков статы/оружие берутся из класса (движок авто-левелит
 * дженериков от баз класса), для именованных — из UnitData.
 * 🆕 Каждая секция — спойлер (клик по шапке).
 */
export default function UnitDetailModal({
  onClose,
  title,
  subtitle,
  portraitUrl,
  team,
  klass,
  classInfo,
  factionName,
  factionDesc,
  count,
  levels,
  chapters,
  items,
  ais,
  unitData,
}: UnitDetailModalProps) {
  const bases = unitData?.bases ?? classInfo?.bases;
  const growths = unitData?.growths ?? classInfo?.growths;
  const weaponRanks = getUsableWeaponRanks(
    unitData?.wexp_gain ?? classInfo?.wexp_gain
  );
  const description = unitData?.desc || classInfo?.desc;
  const lvLabel = levelRangeLabel(levels);
  const isGeneric = !unitData;
  const teamBadge =
    team === "player"
      ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30"
      : team === "other"
      ? "bg-green-500/15 text-green-700 dark:text-green-300 border-green-500/30"
      : "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative bg-card rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border animate-in zoom-in-95 duration-150"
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
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 p-6">
          {/* Левая колонка: портрет */}
          <div className="flex flex-col items-center">
            <div className="relative w-full max-w-[240px] rounded-lg overflow-hidden border-2 shadow-lg bg-muted">
              <PortraitImage
                url={portraitUrl}
                alt={title}
                containerClassName="w-full"
                className="w-full"
              />
              {count > 1 && (
                <div className="absolute top-2 right-2 bg-red-500 text-white rounded-full px-2 py-0.5 text-xs font-bold shadow-lg">
                  ×{count}
                </div>
              )}
            </div>
            <div className="mt-4 text-center w-full">
              <h2 className="text-xl font-bold">{title}</h2>
              {subtitle && (
                <p className="text-xs text-muted-foreground italic mt-0.5">
                  {subtitle}
                </p>
              )}
              <div className="flex items-center justify-center gap-2 mt-2 flex-wrap">
                <span
                  className={`inline-block px-2.5 py-1 text-xs font-medium rounded-full border ${teamBadge}`}
                >
                  {teamLabel(team)}
                </span>
                {lvLabel && (
                  <span className="text-xs text-muted-foreground">
                    {lvLabel}
                  </span>
                )}
              </div>
            </div>
          </div>
          {/* Правая колонка */}
          <div className="space-y-4 min-w-0">
            <Section title="Overview" icon={<Users className="h-4 w-4" />}>
              <div className="space-y-1.5">
                {count > 1 && (
                  <p className="text-sm">
                    <span className="font-semibold">{count}</span>{" "}
                    <span className="text-muted-foreground">
                      identical units on the battlefield
                    </span>
                  </p>
                )}
                {chapters.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs text-muted-foreground">
                      Appears in:
                    </span>
                    {chapters.map((n) => (
                      <span
                        key={n}
                        className="px-2 py-0.5 text-xs rounded border bg-background font-medium"
                      >
                        {chapterLabel(n)}
                      </span>
                    ))}
                  </div>
                )}
                {factionName && (
                  <div className="flex items-start gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <span className="text-sm font-medium">{factionName}</span>
                      {factionDesc && (
                        <p className="text-xs text-muted-foreground italic">
                          {factionDesc}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </Section>
            {description && (
              <Section
                title="Description"
                icon={<ScrollText className="h-4 w-4" />}
              >
                <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">
                  {description}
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
            {bases && (
              <Section title="Stats" icon={<Activity className="h-4 w-4" />}>
                <StatsGrid
                  bases={bases}
                  growths={growths}
                  basesTitle={isGeneric ? "Class bases (Lv 1)" : "Base stats"}
                  growthsTitle={isGeneric ? "Class growths" : "Growth rates"}
                />
                {isGeneric && (
                  <p className="text-[10px] text-muted-foreground italic mt-1.5">
                    Generic units auto-level from these class bases — actual
                    in-game stats depend on their level.
                  </p>
                )}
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
            {items.length > 0 && (
              <Section title="Equipment" icon={<Sword className="h-4 w-4" />}>
                <div className="flex flex-wrap gap-1">
                  {items.map(([itemName, droppable], i) => (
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
              </Section>
            )}
            {ais && ais.length > 0 && (
              <Section title="AI Behavior" icon={<Target className="h-4 w-4" />}>
                <div className="flex flex-wrap gap-1">
                  {ais.map((ai) => (
                    <span
                      key={ai}
                      className="px-2 py-0.5 text-xs rounded border bg-background"
                    >
                      {ai}
                    </span>
                  ))}
                </div>
              </Section>
            )}
            {klass && (
              <div className="pt-3 border-t text-xs text-muted-foreground">
                Class nid:{" "}
                <code className="text-[10px] bg-muted px-1.5 py-0.5 rounded">
                  {klass}
                </code>
                {unitData && (
                  <span className="ml-2">
                    Unit nid:{" "}
                    <code className="text-[10px] bg-muted px-1.5 py-0.5 rounded">
                      {unitData.nid}
                    </code>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 🆕 Секция = спойлер: клик по шапке сворачивает/раскрывает. По умолчанию раскрыта. */
function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer border-b pb-1"
      >
        <h3 className="text-sm font-semibold flex items-center gap-1.5 text-foreground/90 min-w-0">
          {icon}
          {title}
        </h3>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && <div>{children}</div>}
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