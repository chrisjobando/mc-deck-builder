import { ALL_PACKS } from '@/lib/packs';

import type { EncounterSet } from '@/lib/lobby';

// MarvelCDB classifies these separately from the modular sets in the card sync.
export const EXPERT_SETS = new Map([
  ['expert', 'Expert'],
  ['expert_ii', 'Expert II'],
]);

// Named modular slots in MarvelCDB main-scheme Contents, not fixed sets or random draws.
const RECOMMENDATIONS: Partial<Record<string, string[]>> = {
  absorbing_man: ['hydra_patrol'],
  apocalypse: ['dark_riders', 'infinites'],
  baron_zemo: ['scientist_supreme', 's.h.i.e.l.d.'],
  batroc: ['a.i.m._science', 'batrocs_brigade'],
  black_widow_villain: ['a.i.m._abduction', 'a.i.m._science'],
  brotherhood_of_badoon: ['band_of_badoon'],
  crossbones: ['hydra_assault', 'weap_master', 'legions_of_hydra'],
  dark_beast: ['dystopian_nightmare'],
  ebony_maw: ['armies_of_titan', 'black_order'],
  en_sabah_nur: ['celestial_tech', 'clan_akkaba'],
  enchantress_villain: ['trickster_magic'],
  escape_the_museum: ['menagerie_medley'],
  four_horsemen: ['dystopian_nightmare', 'hounds'],
  god_of_lies: ['trickster_magic'],
  hela: ['legions_of_hel', 'frost_giants'],
  infiltrate_the_museum: ['menagerie_medley'],
  juggernaut: ['black_tom_cassidy'],
  kang: ['temporal'],
  kingpin: ['tombstone', 'tracksuit_mafia'],
  klaw: ['masters_of_evil'],
  loki: ['enchantress', 'frost_giants'],
  'm.o.d.o.k.': ['scientist_supreme'],
  magneto_villain: ['acolytes'],
  mansion_attack: ['mystique'],
  master_mold: ['zero_tolerance'],
  mister_sinister: ['nasty_boys'],
  morlock_siege: ['military_grade', 'mutant_slayers'],
  mutagen_formula: ['goblin_gimmicks'],
  mysterio: ['whispers_of_paranoia'],
  nebula: ['space_pirates'],
  on_the_run: ['military_grade', 'nasty_boys'],
  project_wideawake: ['sentinels'],
  red_skull: ['hydra_assault', 'hydra_patrol'],
  rhino: ['bomb_scare'],
  risky_business: ['goblin_gimmicks'],
  ronan: ['kree_militant'],
  sabretooth: ['brotherhood', 'mystique'],
  sandman: ['down_to_earth'],
  stryfe: ['extreme_measures', 'mutant_insurrection'],
  taskmaster: ['weap_master'],
  thanos: ['black_order', 'children_of_thanos'],
  tower_defense: ['armies_of_titan'],
  ultron: ['under_attack'],
  unus: ['dystopian_nightmare'],
  venom: ['down_to_earth'],
  venom_goblin: ['goblin_gear'],
  zola: ['under_attack'],
};

export const STANDARD_SETS = new Map([
  ['standard', 'Standard'],
  ['standard_ii', 'Standard II'],
  ['standard_iii', 'Standard III'],
]);

export function difficultyOptions(sets: EncounterSet[], villain: string | null) {
  const crew = sets.some((set) => set.setCode === villain && set.packName === 'The Wrecking Crew');
  return { expert: !crew, standard: !crew && villain !== 'kingpin' };
}

export function encounterSelection(codes: string[]) {
  return {
    expert: codes.find((code) => EXPERT_SETS.has(code)) ?? '',
    modules: codes.filter((code) => !STANDARD_SETS.has(code) && !EXPERT_SETS.has(code)),
    standard: codes.find((code) => STANDARD_SETS.has(code)) ?? 'standard',
  };
}

export function matchingVillains(sets: EncounterSet[], box: string, query: string) {
  const term = query.trim().toLowerCase().replaceAll('.', '');
  return sets.filter(
    (set) =>
      set.setType === 'villain' &&
      (!box || set.packName === box) &&
      set.setName.toLowerCase().replaceAll('.', '').includes(term)
  );
}

export function modulesForVillain(
  sets: EncounterSet[],
  current: string[],
  previous: string,
  next: string
) {
  if (previous === next) return current;
  const oldDefaults = recommendedModules(sets, previous);
  const extras = current.filter((code) => !oldDefaults.includes(code));
  return [...new Set([...recommendedModules(sets, next), ...extras])];
}

export function recommendedModules(sets: EncounterSet[], villain: string) {
  const codes = Object.hasOwn(RECOMMENDATIONS, villain) ? RECOMMENDATIONS[villain] : undefined;
  return (codes ?? []).filter((code) =>
    sets.some((set) => set.setType === 'modular' && set.setCode === code)
  );
}

export function villainBoxes(sets: EncounterSet[]) {
  const names = new Set(
    sets.flatMap((set) => (set.setType === 'villain' && set.packName ? [set.packName] : []))
  );
  const ordered: string[] = [];
  for (const { name } of ALL_PACKS) {
    if (names.delete(name)) ordered.push(name);
  }
  // Keep newly synced boxes selectable before they enter the release catalog.
  return [...ordered, ...[...names].sort()];
}
