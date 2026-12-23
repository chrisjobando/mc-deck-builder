import {
  difficultyOptions,
  encounterSelection,
  modulesForVillain,
  recommendedModules,
} from '@/lib/scenario';

import type { EncounterSet } from '@/lib/lobby';
import type { LobbySnapshot } from '@/lib/sessions';

export function createScenario(
  sets: EncounterSet[],
  initial?: Pick<LobbySnapshot, 'villainSetCode' | 'modularSetCodes'>,
  locked: boolean | (() => boolean | undefined) = false
) {
  let villain = $state(initial?.villainSetCode ?? '');
  const selection = encounterSelection(initial?.modularSetCodes ?? []);
  let modules = $state(selection.modules);
  let standard = $state(selection.standard);
  let expert = $state(selection.expert);
  let query = $state('');
  const difficulty = $derived(difficultyOptions(sets, villain));
  const recommended = $derived(recommendedModules(sets, villain));
  return {
    choose(next: string) {
      if (villain === next) return;
      modules = modulesForVillain(sets, modules, villain, next);
      villain = next;
    },
    get difficulty() {
      return difficulty;
    },
    get expert() {
      return expert;
    },
    get isRecommended() {
      return (
        modules.length === recommended.length && recommended.every((code) => modules.includes(code))
      );
    },
    get locked() {
      return typeof locked === 'function' ? locked() : locked;
    },
    get matches() {
      return sets.filter(
        (s) =>
          s.setType === 'modular' &&
          `${s.setName} ${s.packName ?? ''}`.toLowerCase().includes(query.toLowerCase().trim())
      );
    },
    get modules() {
      return modules;
    },
    get query() {
      return query;
    },
    get recommended() {
      return recommended;
    },
    remove(code: string) {
      modules = modules.filter((item) => item !== code);
    },
    setExpert(value: string) {
      expert = value;
    },
    setModules(value: string[]) {
      modules = value;
    },
    setQuery(value: string) {
      query = value;
    },
    setStandard(value: string) {
      standard = value;
    },
    sets,
    get standard() {
      return standard;
    },
    get value() {
      return {
        villainSetCode: villain || null,
        modularSetCodes: [
          ...(difficulty.standard ? [standard] : []),
          ...(difficulty.expert && expert ? [expert] : []),
          ...modules,
        ],
      };
    },
    get villain() {
      return villain;
    },
  };
}
