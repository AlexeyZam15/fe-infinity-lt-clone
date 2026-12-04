import { chooseMultipleMusic } from "@/ai/choose-music.ts";
import { ChapterIdea } from "@/ai/types/chapter-idea.ts";

export interface SelectChapterMusicResult {
  playerPhaseMusic: string;
  enemyPhaseMusic: string;
  introMusic: string;
  outroMusic: string;
}

/**
 * Batched music selection: 4 scenarios -> 1 AI call.
 */
export default async function selectChapterMusic({
  chapterIdea,
  disallowedSongs,
}: {
  chapterIdea: ChapterIdea;
  disallowedSongs: string[];
}): Promise<SelectChapterMusicResult> {
  const musicChoices = await chooseMultipleMusic({
    scenarios: [
      {
        key: "playerPhase",
        description: `Player phase music for battle. Should be fast-paced and exciting and uplifting. Battle: ${chapterIdea.battle}`,
      },
      {
        key: "enemyPhase",
        description: `Enemy phase music for battle. Battle: ${chapterIdea.battle}`,
      },
      {
        key: "intro",
        description: `Music for intro scene. Title: ${chapterIdea.title}. Description: ${chapterIdea.intro}`,
      },
      {
        key: "outro",
        description: `Music for conclusion scene. Title: ${chapterIdea.title}. Description: ${chapterIdea.outro}`,
      },
    ],
    disallowedSongIds: disallowedSongs,
  });

  return {
    playerPhaseMusic: musicChoices.playerPhase,
    enemyPhaseMusic: musicChoices.enemyPhase,
    introMusic: musicChoices.intro,
    outroMusic: musicChoices.outro,
  };
}