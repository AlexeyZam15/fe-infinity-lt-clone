import type { AppearanceDossier } from "@/ai/types/appearance-dossier.ts";

// ============================================================================
// 🆕 ДЕТЕРМИНИРОВАННАЯ сборка портретного промпта. БЕЗ LLM.
//
// Промпт = стиль-якорь (GBA Fire Emblem painterly pixel-art) + арт-направление
// из tone игры + краткая выжимка из полей досье + форматный хвост (плоский фон
// RGB(128,160,128), запрет цвета внутри персонажа, «будут сильно ужимать»).
// Никаких координат атласа.
//
// 🆕 Якорь «GBA-style Fire Emblem painterly pixel-art» ОБЯЗАТЕЛЕН: без него
// image-генератор рисует «просто пиксель-арт», а не узнаваемый FE-GBA-look.
//
// Поскольку сборка чистая и дешёвая, её можно применять при КАЖДОМ чтении
// досье — старые сохранённые промпты автоматически заменяются, без Regenerate.
// ============================================================================

export interface PortraitPromptContext {
  tone?: string;
  worldName?: string;
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Короткий промпт для image-генератора. Стиль-якорь FE-GBA + направление из tone. */
export function buildPortraitPrompt(
  dossier: Partial<AppearanceDossier>,
  ctx: PortraitPromptContext = {},
): string {
  // Поля досье уже несут собственную пунктуацию — не добавляем лишние точки.
  const core = [
    clean(dossier.summary),
    clean(dossier.skin) && `Skin: ${clean(dossier.skin)}`,
    clean(dossier.hair) && `Hair: ${clean(dossier.hair)}`,
    clean(dossier.eyes) && `Eyes: ${clean(dossier.eyes)}`,
    clean(dossier.clothing) && `Wears: ${clean(dossier.clothing)}`,
    clean(dossier.distinctiveFeatures),
  ]
    .filter((s): s is string => !!s)
    .join(" ");

  const tone = clean(ctx.tone);
  const style = tone ? `Art direction: ${tone}. ` : "";

  return (
    `${style}GBA-style Fire Emblem painterly pixel-art portrait, head and shoulders, crisp 1-pixel outlines. ${core} ` +
    `Background: one flat solid color, exactly RGB(128, 160, 128). ` +
    `The character must NOT contain RGB(128, 160, 128) anywhere — that color is for the background only. ` +
    `Keep in mind the image will be heavily downscaled.`
  );
}

/** Пересчитывает portraitPrompt из остальных полей (старое значение игнорируется). */
export function normalizeAppearanceDossier(
  dossier: AppearanceDossier,
  tone?: string,
  worldName?: string,
): AppearanceDossier {
  return {
    ...dossier,
    portraitPrompt: buildPortraitPrompt(dossier, { tone, worldName }),
  };
}

/** Нормализует досье всех персонажей игры (для встраивания в DB-чтение). */
export function normalizeGameDossiers<
  T extends { tone?: string; worldSummary?: { worldName?: string }; characters?: Array<{ appearanceDossier?: AppearanceDossier }> },
>(game: T): T {
  const worldName = game.worldSummary?.worldName;
  for (const c of game.characters ?? []) {
    if (c.appearanceDossier) {
      c.appearanceDossier = normalizeAppearanceDossier(c.appearanceDossier, game.tone, worldName);
    }
  }
  return game;
}