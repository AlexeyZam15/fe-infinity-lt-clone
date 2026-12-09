import copyFileToLtMaker from "@/file-io/copy-file-to-lt-maker.ts";
import { appendPortraitsJson } from "@/game-engine-io/write-character/append-portraits-json.ts";
import { appendUnit } from "@/game-engine-io/write-character/append-units.ts";
import { stubCharacterCedric } from "@/test-data/stub-characters.ts";
import { Character } from "@/types/character/character.ts";
import { resolveKlassNid } from "@/ai/create-unit-data/resolve-klass.ts";
import { getProjectClassNids } from "@/game-engine-io/get-project-class-nids.ts";

export default async function writeCharacter({
  character,
  projectNameEndingInDotLtProj,
}: {
  character: Character;
  projectNameEndingInDotLtProj: string;
}): Promise<void> {
  // Add portrait file
  await copyFileToLtMaker({
    filePathInServer: `assets/portraits/${character.portraitMetadata.originalName}.png`,
    ltMakerSubdirectory: `${projectNameEndingInDotLtProj}/resources/portraits`,
    newFileName: `${character.unitData.nid}.png`,
  });

  await appendPortraitsJson({
    projectNameEndingInDotLtProj,
    nid: character.unitData.nid,
    blinkingOffset: character.portraitMetadata.blinkingOffset,
    smilingOffset: character.portraitMetadata.smilingOffset,
  });

  // Предохранитель: итоговый klass обязан существовать в classes.json проекта.
  // Покрывает любые пути назначения (включая небоевых и repair).
  const validClassNids = await getProjectClassNids(projectNameEndingInDotLtProj);
  const firstSeenAs = character.characterIdea?.firstSeenAs;
  const resolvedKlass = resolveKlassNid(character.unitData.klass, validClassNids, {
    role:
      firstSeenAs === "non-playable character" ? "civilian" :
      firstSeenAs === "boss" ? "boss" : "combat",
    unitName: character.unitData.nid,
  });
  const unitData = resolvedKlass === character.unitData.klass
    ? character.unitData
    : { ...character.unitData, klass: resolvedKlass };

  // Append to units.json
  await appendUnit({
    projectNameEndingInDotLtProj,
    unitData,
  });
}

if (import.meta.main) {
  await writeCharacter({
    character: stubCharacterCedric,
    projectNameEndingInDotLtProj: "_echoes-of-the-forsaken.ltproj",
  });
}