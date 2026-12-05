import { chooseMultipleMusic } from "@/ai/choose-music.ts";
import modifyConstant from "@/game-engine-io/modify-constant.ts";

export default async function chooseTopLevelMusic({
  projectNameEndingInDotLtProj,
  gameTitle,
  gameDescription,
  tone,
}: {
  projectNameEndingInDotLtProj: string;
  gameTitle: string;
  gameDescription: string;
  tone: string;
}): Promise<string[]> {
  const promotionMusic = 'fdlan-winds';

  // ✅ BATCH: один запрос вместо двух
  const choices = await chooseMultipleMusic({
    scenarios: [
      {
        key: "mainTheme",
        description: `Title main theme for game. Title: ${gameTitle}. Description: ${gameDescription}. Tone: ${tone}`
      },
      {
        key: "gameOver",
        description: `Game Over music for game. Title: ${gameTitle}. Description: ${gameDescription}. Tone: ${tone}`
      }
    ]
  });

  const mainTheme = choices.mainTheme;
  const gameOverMusic = choices.gameOver;

  await modifyConstant({
    projectNameEndingInDotLtProj,
    key: "music_main",
    newValue: mainTheme,
  });
  await modifyConstant({
    projectNameEndingInDotLtProj,
    key: "music_promotion",
    newValue: promotionMusic,
  });
  await modifyConstant({
    projectNameEndingInDotLtProj,
    key: "music_game_over",
    newValue: gameOverMusic,
  });

  return [mainTheme, promotionMusic, gameOverMusic];
}