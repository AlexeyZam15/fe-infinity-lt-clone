// ============================================================================
// 🆕 UNIVERSE CANON: франшиза/сеттинг — отдельная сущность, а не примесь в тексте.
//
// ПРОБЛЕМА, которую это лечит: «Warhammer 40k» жил только внутри prose
// (narrativeOverview / worldSummary.description). До генератора расы и внешности
// доезжали лишь первые 1200 символов пересказа сюжета, где франшизы могло не быть
// вовсе, а рядом лежало «adapted for the Fire Emblem 8 engine» → модель считала
// вселенной Fire Emblem.
//
// ТЕПЕРЬ:
//   • universe хранится в worldSummary.universe (канон, строка-имя);
//   • inferUniverse() выводит франшизу ДЕТЕРМИНИРОВАННО из текстов (без LLM);
//   • universeCanonBlock() отдаёт компактный блок правил под конкретный скоуп
//     (мир / каст / видовая анатомия / внешность / глава).
//
// ENGINE ≠ UNIVERSE: движок FE8/LT (классы, типы оружия, предметы, статы)
// остаётся ванильным всегда — вселенная меняет лор, виды, фракции, материалы,
// имена и арт, но не список классов движка.
//
// Модуль ЧИСТЫЙ: без Deno-IO, без LLM, без импортов проекта.
// ============================================================================

export type UniverseKey =
  | "warhammer40k"
  | "warhammerFantasy"
  | "ageOfSigmar"
  | "fireEmblem"
  | "fallout"
  | "starWars"
  | "starTrek"
  | "tolkien"
  | "cyberpunk"
  | "dnd"
  | "warcraft"
  | "souls"
  | "massEffect"
  | "halo"
  | "custom"
  | "generic";

export type CanonScope = "world" | "cast" | "species" | "appearance" | "chapter";

export interface UniverseCanon {
  key: UniverseKey;
  /** Каноническое имя сеттинга — это и лежит в worldSummary.universe. */
  label: string;
  /** Маркеры детекта (по текстам лора/мира/тона). */
  test: RegExp;
  /** Правила видовой биологии — для genRaceDossier. */
  species: string;
  /** Фракции, ранги, роли, валюта — для каста и глав. */
  cast: string;
  /** Материалы, снаряга, фактуры — для внешности и предметов. */
  gear: string;
  /** Палитра-подсказка (muted CRT). */
  palette: string;
  /** Жёсткие «нельзя». */
  forbidden: string;
}

const ENGINE_NOTE =
  "ENGINE IS NOT THE UNIVERSE: the game runs on the Fire Emblem 8 / Lex Talionis engine, so classes, " +
  "weapon types (Sword/Lance/Axe/Bow/Anima/Light/Dark/Staff), items and stats stay vanilla FE8. " +
  "The universe changes lore, species, factions, names, materials and art direction — never the engine's class list. " +
  "Never write engine talk («adapted for the FE8 engine», «GBA constraints») into world/lore text.";

export const UNIVERSE_CANONS: UniverseCanon[] = [
  {
    key: "ageOfSigmar",
    label: "Warhammer: Age of Sigmar",
    test: /age of sigmar|\baos\b|sigmarite|stormcast|realmgate|ghyran|aqshy|chamon|shyish|ghur\b|nighthaunt|fyreslayers|kharadron/i,
    species:
      "Mortal Realms species: Stormcast Eternals are reforged golden demigods in sigmarite plate; Orruks are huge tusked green brutes, Grot/Gloomspite runts are diminutive; Sylvaneth are bark-and-leaf spirits; Fyreslayers are bare-chested duardin with ur-gold runes; Kharadron are bearded duardin in sealed brass suits; Nighthaunt are spectral dead. Never mix in 40k technology.",
    cast:
      "Factions: Grand Alliances (Order, Chaos, Death, Destruction), Stormcast hosts, Orruk warclans, Gloomspite Gitz, Cities of Sigmar, Skaven, Slaves to Darkness. Ranks: Lord-Celestant, Warboss, Megaboss, Runemaster. Currency: aqua ghyranis, ur-gold, realm-trade barter — not modern money.",
    gear:
      "Sigmarite gold plate, ur-gold runes, brass and copper aeronaut gear, bone and fungus charms, hide and leather straps, realmstone shards. Weathered mythic metal, never plastic or chrome.",
    palette: "tarnished gold, moss green, bone ivory, brass, rust brown, storm grey, charcoal",
    forbidden:
      "no lasguns/boltguns/promethium, no Imperial Guard, no neon cyberware, no clean sci-fi surfaces, no medieval European heraldry copied from Warhammer Fantasy",
  },
  {
    key: "warhammerFantasy",
    label: "Warhammer Fantasy (the Old World)",
    test: /warhammer fantasy|the old world|old world\b|bretonnia|reikland|skaven|black orc|snotling|witch hunter|sigmar\b|ulric|nagash|grand cathay|kislev/i,
    species:
      "Old World species: Orcs are tusked green brutes with heavy jaws, Goblins are small wiry runts, Snotlings smaller still; Dwarfs are short, broad, heavily bearded; Elves are slender with pointed ears; Skaven are rat-men with snouts and tails; Beastmen are horned goat-headed mutants; Undead are dried or rotting corpses. No 40k technology or alien bioforms.",
    cast:
      "Factions: the Empire, Bretonnia, Dwarf Holds, Orc & Goblin tribes, Skaven clans, Vampire Counts, Warriors of Chaos. Ranks: Elector Count, Warboss, Big Boss, Thane, Clan Chief. Currency: gold crowns, silver shillings, teeth among orcs.",
    gear:
      "Hand-forged iron and steel plate, riveted mail, boiled leather, coarse wool, wooden shields, crude orc scrap, bone trophies, wax purity seals. Gunpowder is rare and crude (handgunners, blunderbusses).",
    palette: "moss green, iron grey, rust brown, ochre, leather brown, bone ivory, blood maroon",
    forbidden:
      "no power armour, no lasguns or promethium, no Space Marines, no cyberware, no modern Earth brands",
  },
  {
    key: "warhammer40k",
    label: "Warhammer 40,000",
    test:
      /warhammer\s*40|40[.,\s]?000|\b40k\b|imperium|imperial guard|astra militarum|steel legion|space marine|adeptus|astartes|armageddon|waaagh|warboss|\bgoff\b|bad moon|evil sunz|deathskull|blood axe|snakebite|necron|tyranid|eldar|\btau\b|gretchin|\bgrot\b|\bsquig\b|promethium|commissar|inquisit|hive city|khorne|nurgle|tzeentch|slaanesh|ork boy|mekboy|painboy|weirdboy/i,
    species:
      "40k biology is fixed: ORKS are fungal alien berserkers — green leathery hide, protruding tusked lower jaw, heavy brow ridge, small pointed ears, thick neck and slab shoulders; they grow larger with status, and their tech is welded scrap. GROTS/Gretchin are diminutive runts (thin neck, narrow shoulders, never bull-necked), Snotlings smaller still; Squigs are non-humanoid fungal beasts. HUMANS are baseline Imperial stock — ordinary hair colours, no anime palette, weathered skin. OGRYNS are huge dull-eyed abhumans. ELDAR are tall, slender, almond-eyed aliens. TAU are grey-blue hooved humanoids with a cranial slit. NECRONS are skeletal living metal. TYRANIDS are chitin, claw and bio-cannon. Never give an ork elven grace or a human a tusked jaw.",
    cast:
      "Factions and ranks must be 40k-native: ork clans (Goff, Bad Moons, Evil Sunz, Deathskulls, Blood Axes, Snakebites) with Warboss / Nob / Mekboy / Painboy / Weirdboy / Runtherd and grot orderlies; the Imperium with Astra Militarum regiments (e.g. Armageddon Steel Legion), Commissars, Adeptus Mechanicus, Inquisition, Adepta Sororitas, Space Marine chapters; Chaos, Eldar, Tau, Necrons, Tyranids as the setting demands. Ork currency is TEETH (teef). Faith is the Emperor / Mork & Gork, never generic pantheons.",
    gear:
      "Ork kit: rusted scrap plate, welded iron, crude rivets and bolts, fungal leather, squig hide, chain and wire, bone trophies, oilcloth rags. Imperial kit: olive-drab flak or carapace armour, brass fittings, rebreather masks, promethium tanks, aquila insignia, purity seals. Everything is grimy, industrial, battle-worn and repaired by hand.",
    palette:
      "moss/olive green skin, rust brown, iron grey, red ochre warpaint, bone ivory, tarnished brass, charcoal — muted industrial CRT tones",
    forbidden:
      "no anime bishonen faces, no medieval European heraldry or plate-and-cape fantasy kit, no wizards with fireballs (psykers and the Warp instead), no katanas, no clean stainless chrome or neon plastic, no modern Earth brands",
  },
  {
    key: "fireEmblem",
    label: "Fire Emblem",
    test: /fire emblem|magvel|elyos|tellius|jugdral|archanea|valentia|fodlan|ylisse|sacred stones|blazing blade|three houses|\bfe8\b/i,
    species:
      "FE species: humans of many nations; Manakete/laguz shifters read as human with a subtle tell (scale patch, slit pupil, fangs); pegasi and wyvern mounts; the dead are pale, never rotting zombies unless the lore says so. Keep the anime-adjacent JRPG face design.",
    cast:
      "Factions are kingdoms, empires, churches and mercenary bands; ranks are Lord, Knight, General, Bishop, Sage, Mercenary. Currency: gold. Magic is Anima/Light/Dark tomes and staves.",
    gear:
      "Clean medieval-fantasy plate and mail, wool cloaks, leather belts, embroidered tabards, silver and gold trim, tome pouches, staff heads. Bright readable JRPG colours.",
    palette: "royal blue, crimson, pale gold, silver, cream, forest green, warm tan",
    forbidden: "no guns, no power armour, no cyberware, no industrial scrap, no grimdark grime",
  },
  {
    key: "fallout",
    label: "Fallout",
    test: /fallout|vault\s*\d|brotherhood of steel|super mutant|\bncr\b|enclave\b|capital wasteland|mojave|deathclaw|pip-?boy/i,
    species:
      "Fallout stock: humans weathered by radiation; Ghouls are desiccated irradiated survivors (peeling skin, no nose cartilage); Super Mutants are huge grey-green hulks with heavy jaws; Deathclaws are horned reptilian predators; robots are boxy utility frames. No fantasy races.",
    cast:
      "Factions: Vault dwellers, Brotherhood of Steel, NCR, Enclave, raiders, Caesar's Legion, Free States. Ranks: Overseer, Paladin, Scribe, Ranger, Centurion. Currency: bottle caps.",
    gear:
      "Pre-war scrap: riveted metal armour, leather harness, tire-tread pauldrons, dusty fatigues, patched denim, gas masks, cracked goggles, pip-boy straps, rusted rebar. Retro-atomic 1950s shapes, everything sun-bleached and dusty.",
    palette: "dust tan, rust brown, olive drab, faded blue, bone cream, iron grey, charcoal",
    forbidden: "no magic, no medieval plate, no elves or orks, no clean modern plastics",
  },
  {
    key: "starWars",
    label: "Star Wars",
    test: /star wars|jedi|sith|mandalor|clone trooper|galactic empire|rebel alliance|wookiee|twi'?lek|rodian|beskar/i,
    species:
      "Star Wars species keep their canon anatomy: Twi'lek head-tails, Togruta montrals, Zabrak horns, Wookiee fur, Rodian snouts and fin-ears, Duros bulbous heads. Humans are ordinary. Droids are plated machines with photoreceptors.",
    cast:
      "Factions: Jedi Order, Sith, Galactic Empire, Rebel Alliance, Mandalorian clans, Hutt cartels, Bounty Hunter Guild. Ranks: Master, Padawan, Moff, General, Mandalore. Currency: credits.",
    gear:
      "Flight suits and harnesses, plastoid armour plates, beskar beskar-gam, robes and wraps, breath masks, utility belts, blaster-worn leather. Clean-but-used sci-fi surfaces.",
    palette: "sand tan, off-white, slate grey, deep red, bronze, olive, charcoal",
    forbidden: "no medieval plate, no magic tomes, no fantasy elves, no ork tusks",
  },
  {
    key: "starTrek",
    label: "Star Trek",
    test: /star trek|starfleet|klingon|vulcan|romulan|borg\b|cardassian|bajoran|ferengi|andorian/i,
    species:
      "Trek species keep canon anatomy: Vulcan upswept brows and pointed ears, Klingon cranial ridges, Romulan subtle brows, Cardassian neck ridges, Bajoran nose ridges, Andorian antennae, Borg implants over pale flesh.",
    cast:
      "Factions: Starfleet, Klingon Empire, Romulan Star Empire, Cardassian Union, Borg Collective, Ferengi Alliance. Ranks: Captain, Commander, Gul, DaiMon. Currency: credits/latinum, post-scarcity Federation.",
    gear: "Uniform fabric with rank pips, combadges, sealed environmental suits, sleek alloy plating, clean panel seams.",
    palette: "command red, science blue, operations gold, hull grey, off-white, charcoal",
    forbidden: "no medieval armour, no magic, no grime-caked scrap, no fantasy species",
  },
  {
    key: "tolkien",
    label: "Middle-earth (Tolkien)",
    test: /middle[- ]earth|tolkien|lord of the rings|the hobbit|gondor|rohan|mordor|isengard|numenor|lothlorien|erebor/i,
    species:
      "Tolkien stock: Hobbits are small, round-faced, bare-footed with curly hair; Dwarves are broad and long-bearded; Elves are fair, ageless, sharp-featured; Orcs are sallow or swart, stooped, tusk-toothed and cruel; Uruk-hai are taller and straighter; Trolls are massive and dull. Never 40k fungal biology.",
    cast:
      "Factions: Gondor, Rohan, the Shire, Rivendell, Lothlórien, Erebor, Isengard, Mordor. Ranks: Steward, King, Marshal, Thain, Captain of the Host. Currency: silver pennies, barter.",
    gear:
      "Hand-forged mail and plate, wool cloaks with leaf brooches, tooled leather, wooden bows, iron helms with nasal guards, Elven filigree. Everything hand-made and pre-industrial.",
    palette: "forest green, iron grey, silver, deep brown, autumn gold, stone grey, charcoal",
    forbidden: "no guns, no machinery, no power armour, no neon, no anime hair colours",
  },
  {
    key: "cyberpunk",
    label: "Cyberpunk",
    test: /cyberpunk|night city|arasaka|militech|netrunner|ripperdoc|chrome\b|corpo\b|braindance/i,
    species:
      "Only humans (heavily augmented) and machines: chrome limbs, optical implants, subdermal plating, synthetic skin panels. No fantasy species, no aliens unless the lore names them.",
    cast:
      "Factions: megacorps (Arasaka, Militech), gangs, fixers, netrunners, nomads, NCPD/MaxTac. Ranks: exec, fixer, solo, rockerboy. Currency: eurodollars (eddies).",
    gear:
      "Ballistic weave, armoured synthleather jackets, chrome cyberlimbs, cable looms, LED trim, tactical goggles, printed nylon straps. Neon-lit but worn and scratched.",
    palette: "cold slate, gunmetal, acid cyan, magenta accent, off-white, charcoal, dull amber",
    forbidden: "no medieval plate, no magic, no elves or orks, no clean fantasy robes",
  },
  {
    key: "dnd",
    label: "Dungeons & Dragons",
    test: /dungeons?\s*(?:and|&)\s*dragons|\bd&d\b|forgotten realms|faerun|baldur|neverwinter|waterdeep|ravenloft|dragonlance|eberron/i,
    species:
      "D&D species: humans, elves (pointed ears, slender), dwarves (broad, bearded), halflings (small, round), tieflings (horns, tail, tinted skin), dragonborn (scaled snouts), half-orcs (grey-green skin, small tusks), gnomes. Follow the named realm's flavour.",
    cast:
      "Factions: city factions, churches, guilds, adventuring companies, cults. Ranks: Lord, Archmage, Guildmaster, High Priest. Currency: gold pieces. Magic is arcane/divine with components.",
    gear: "Plate and mail, robes with sigils, leather harness, holy symbols, component pouches, staffs and wands, torch-worn travel kit.",
    palette: "deep blue, crimson, brass gold, leather brown, forest green, silver, charcoal",
    forbidden: "no firearms unless the realm allows them, no power armour, no cyberware, no industrial scrap",
  },
  {
    key: "warcraft",
    label: "Warcraft (Azeroth)",
    test: /warcraft|azeroth|orgrimmar|stormwind|lich king|burning legion|silvermoon|thunder bluff|dalaran|pandaria/i,
    species:
      "Azeroth species: Orcs are green or brown, tusked and heavily muscled (no fungal biology); Trolls are lanky, tusked, three-fingered; Tauren are bovine minotaurs; Night Elves tall with long ears and glowing eyes; Blood/Void Elves slender; Dwarves short and bearded; Undead Forsaken are skeletal-patched corpses; Draenei hooved with tendrils.",
    cast:
      "Factions: Horde, Alliance, Scourge, Burning Legion, Illidari. Ranks: Warchief, Chieftain, Highlord, Archmage. Currency: gold/silver/copper. Magic is arcane, fel, holy, shamanic.",
    gear: "Oversized stylised plate with huge pauldrons, fur mantles, totems, runed blades, leather straps, glowing gem settings. Bold saturated fantasy shapes.",
    palette: "orc green, crimson, gold, fur brown, fel green, arcane violet, iron grey",
    forbidden: "no guns beyond dwarven rifles, no power armour, no cyberware, no 40k Imperial insignia",
  },
  {
    key: "souls",
    label: "Souls / Elden Ring",
    test: /dark souls|elden ring|lordran|lothric|lands between|tarnished|drangleic|ashen one|undead burg/i,
    species:
      "Souls stock: Hollows are desiccated grey undead with sunken eyes; knights are hollowed humans in battered plate; dragons are ancient stone-scaled; demigods are warped and colossal; the rest are decayed, cursed humans. No bright anime faces.",
    cast:
      "Factions: knightly orders, churches of the flame/gold, covenants, decayed kingdoms. Ranks: Lord, Knight, Saint, Champion. Currency: souls/runes.",
    gear: "Corroded plate and mail, tattered tabards, cracked heraldry, wax-sealed relics, rusted greatswords, bone charms. Everything is decaying and reverent.",
    palette: "ash grey, tarnished gold, dried blood, moss, bone, soot black, cold slate",
    forbidden: "no clean armour, no bright饱和 colours, no modern tech, no cheerful anime styling",
  },
  {
    key: "massEffect",
    label: "Mass Effect",
    test: /mass effect|citadel council|spectre\b|reapers?\b|krogan|turian|asari|quarian|geth\b|salarians?/i,
    species:
      "ME species keep canon anatomy: Turians are plated avian-raptors with mandibles, Krogan are humped reptilian hulks, Asari are blue mono-gendered humanoids with cranial crests, Salarians are big-eyed amphibians, Quarians are masked suits, Geth are synthetic muscle-fibre frames.",
    cast: "Factions: Systems Alliance, Citadel Council, Spectres, Cerberus, merc bands (Blue Suns, Eclipse), geth. Ranks: Commander, Spectre, Primarch. Currency: credits.",
    gear: "Hardsuits with glowing trim, kinetic-barrier plates, omni-tools, sealed helmets, carbon-weave straps. Clean high-tech with battle scoring.",
    palette: "hull grey, alliance blue, amber HUD, krogan tan, asari blue, charcoal, off-white",
    forbidden: "no medieval plate, no magic tomes, no fantasy species, no rusted scrap",
  },
  {
    key: "halo",
    label: "Halo",
    test: /\bhalo\b|\bunsc\b|covenant\b|master chief|sangheili|jiralhanae|forerunner|flood\b|spartan-?ii/i,
    species:
      "Halo stock: Spartans are augmented humans sealed in MJOLNIR armour; Sangheili are tall digitigrade reptilians with split mandibles; Jiralhanae are ape-like brutes; Unggoy are small methane-breathing runts; Kig-Yar are avian; the Flood are warped biomass.",
    cast: "Factions: UNSC, the Covenant, Banished, Forerunner remnants, Insurrectionists. Ranks: Spartan, Shipmaster, Chieftain, Arbiter. Currency: requisition/credits.",
    gear: "MJOLNIR plate with gold visor, sealed harnesses, methane tanks, curved alien alloy armour, glowing energy conduits.",
    palette: "olive armour, gold visor, covenant purple, hull grey, plasma blue, charcoal",
    forbidden: "no medieval plate, no magic, no fantasy species, no rusted medieval scrap",
  },
];

const GENERIC_CANON: UniverseCanon = {
  key: "generic",
  label: "Original setting",
  test: /.^/,
  species:
    "Invent species consistent with the stated world; keep each species' biology internally identical across all its members and never drift into another franchise's designs.",
  cast: "Keep factions, ranks and currency consistent with the stated world and tone.",
  gear: "Keep materials and craftsmanship consistent with the world's technology level.",
  palette: "Muted CRT-era tones matched to the story's tone.",
  forbidden: "no imported franchise insignia, no technology above the world's stated level",
};

function customCanon(label: string): UniverseCanon {
  return {
    ...GENERIC_CANON,
    key: "custom",
    label,
    species:
      `Every species must be native to «${label}» as the user's concept describes it. Keep species biology identical across members; never substitute another franchise's designs.`,
    cast: `Factions, ranks, currency and faith must come from «${label}» / the user's concept, not from generic fantasy.`,
    gear: `Materials and craftsmanship must match «${label}»'s technology level and the user's concept.`,
    forbidden:
      "no generic medieval-fantasy substitution, no imported franchise insignia, no technology above the setting's level",
  };
}

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
}

/** Детект франшизы по текстам (порядок = специфичное раньше общего). */
export function detectUniverse(...texts: (string | undefined)[]): UniverseCanon | null {
  const hay = texts.map(clean).filter(Boolean).join(" \n ");
  if (!hay) return null;
  for (const canon of UNIVERSE_CANONS) if (canon.test.test(hay)) return canon;
  // «Warhammer» без уточнения → 40k (самый частый случай в проекте).
  if (/warhammer/i.test(hay)) return UNIVERSE_CANONS.find((c) => c.key === "warhammer40k")!;
  return null;
}

/**
 * Канон вселенной для вызова: явное имя (worldSummary.universe / ввод пользователя)
 * → детект по текстам → null (никаких выдумок).
 * Неизвестное явное имя уважается как custom-сеттинг.
 */
export function resolveUniverse(
  explicit?: string,
  ...texts: (string | undefined)[]
): UniverseCanon | null {
  const name = clean(explicit);
  if (name) {
    if (/^(none|n\/a|original|original setting|generic|—|-)$/i.test(name)) return GENERIC_CANON;
    const norm = name.toLowerCase();
    for (const canon of UNIVERSE_CANONS) {
      if (canon.label.toLowerCase() === norm || canon.key === norm.replace(/[^a-z0-9]/g, "")) return canon;
    }
    const byText = detectUniverse(name);
    if (byText) return byText;
    return customCanon(name);
  }
  return detectUniverse(...texts);
}

/** Короткая метка для логов/UI («—» если вселенная не определена). */
export function universeLabel(canon?: UniverseCanon | null): string {
  return canon?.label ?? "—";
}

/**
 * Компактный блок канона под скоуп. Пустая строка, если вселенная неизвестна —
 * промпт не должен обрастать пустышками.
 */
export function universeCanonBlock(
  canon: UniverseCanon | null | undefined,
  scope: CanonScope,
): string {
  if (!canon || canon.key === "generic") return "";
  const head = `
═══════════════════════════════════════════════════════════════
UNIVERSE CANON — ${canon.label} (BINDING, OUTRANKS GENERIC FANTASY DEFAULTS):
═══════════════════════════════════════════════════════════════`;
  const lines: string[] = [];
  switch (scope) {
    case "world":
      lines.push(
        `- The setting IS ${canon.label}. Never replace it with generic medieval fantasy and never blend in another franchise.`,
        `- ${canon.cast}`,
        `- ${canon.forbidden}.`,
        `- ${ENGINE_NOTE}`,
      );
      break;
    case "cast":
      lines.push(
        `- Every character, faction, rank and faith must be native to ${canon.label}.`,
        `- ${canon.cast}`,
        `- Species biology: ${canon.species}`,
        `- ${canon.forbidden}.`,
        `- ${ENGINE_NOTE}`,
      );
      break;
    case "species":
      lines.push(
        `- This species belongs to ${canon.label}; its anatomy MUST match that franchise's canon, not generic fantasy.`,
        `- ${canon.species}`,
        `- Materials/technology of this universe (for context only, anatomy line stays anatomy): ${canon.gear}`,
        `- FORBIDDEN: ${canon.forbidden}.`,
      );
      break;
    case "appearance":
      lines.push(
        `- The character belongs to ${canon.label}: species biology, garments, materials and craftsmanship must read as that universe.`,
        `- Species biology: ${canon.species}`,
        `- Materials and wear (collar/shoulders/headwear only — the frame is bust-only, no props): ${canon.gear}`,
        `- Palette accents to prefer: ${canon.palette}.`,
        `- FORBIDDEN: ${canon.forbidden}.`,
      );
      break;
    case "chapter":
      lines.push(
        `- Factions, ranks, faith, currency and place names must be native to ${canon.label}.`,
        `- ${canon.cast}`,
        `- Materials and loot flavour: ${canon.gear}`,
        `- FORBIDDEN: ${canon.forbidden}.`,
        `- ${ENGINE_NOTE}`,
      );
      break;
  }
  return `${head}\n${lines.join("\n")}\n`;
}