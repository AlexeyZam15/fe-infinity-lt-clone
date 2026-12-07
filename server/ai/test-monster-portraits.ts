import choosePortrait from "@/ai/choose-portrait.ts";
import { CharacterIdea } from "@/ai/types/character-idea.ts";

const orcIdea: CharacterIdea = {
  firstName: "Grokthar",
  fullName: "Grokthar the Brutal",
  gender: "male",
  age: "mature adult",
  personality: "brutal, fierce, aggressive warrior who loves battle",
  affinity: "Anima",
  classDirection: "Brute Fighter",
  backstory: "A green-skinned orc warrior from the northern wastes, known for his tusks and brutal combat style.",
  firstSeenAs: "enemy non-boss",
  physicalDescription: "green-skinned orc with tusks, red eyes, bald head, muscular build, wearing brown leather armor",
  inGameDescription: "Brutal orc warrior",
  deathQuote: "The ancestors welcome me to the halls of glory.",
};

const goblinIdea: CharacterIdea = {
  firstName: "Snirk",
  fullName: "Snirk the Sneaky",
  gender: "male",
  age: "young adult",
  personality: "sneaky, cunning, mischievous thief who loves pranks",
  affinity: "Dark",
  classDirection: "Rogue",
  backstory: "A small green goblin with large pointed ears and sharp teeth, known for his cunning tricks.",
  firstSeenAs: "enemy non-boss",
  physicalDescription: "small green-skinned goblin with yellow eyes, large pointed ears, sharp teeth, bald, wearing tattered brown vest",
  inGameDescription: "Sneaky goblin thief",
  deathQuote: "Heh, got me good that time...",
};

console.log("=== Testing Orc Portrait Selection ===");
const orcPortrait = await choosePortrait({ characterIdea: orcIdea, usedPortraits: [] });
console.log(`Chosen portrait for orc: ${orcPortrait}`);
console.log(`Expected: orc_portrait_gba or similar orc/green-skinned warrior\n`);

console.log("=== Testing Goblin Portrait Selection ===");
const goblinPortrait = await choosePortrait({ characterIdea: goblinIdea, usedPortraits: [] });
console.log(`Chosen portrait for goblin: ${goblinPortrait}`);
console.log(`Expected: goblin_portrait_gba or similar goblin/small green creature\n`);

console.log("=== Testing Human Knight (negative control) ===");
const humanIdea: CharacterIdea = {
  firstName: "Aldric",
  fullName: "Sir Aldric the Brave",
  gender: "male",
  age: "young adult",
  personality: "noble, brave, honorable knight",
  affinity: "Light",
  classDirection: "Horse Mounted",
  backstory: "A handsome young knight with blue eyes and blonde hair, sworn to protect the realm.",
  firstSeenAs: "ally",
  physicalDescription: "handsome young man with blue eyes, blonde hair, wearing shiny silver armor",
  inGameDescription: "Noble knight",
  deathQuote: "For the kingdom... I have no regrets.",
};

const humanPortrait = await choosePortrait({ characterIdea: humanIdea, usedPortraits: [] });
console.log(`Chosen portrait for human: ${humanPortrait}`);
console.log(`Expected: NOT orc_portrait_gba or goblin_portrait_gba (should be human knight)\n`);