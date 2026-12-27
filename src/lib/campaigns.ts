import { isRecord } from '@/lib/deckInput';
import { ALL_PACKS } from '@/lib/packs';

import type { EncounterSet } from '@/lib/lobby';

export const CUSTOM_CAMPAIGN = 'custom';

export type Campaign = CampaignPlan & { id: string; next: string | null };
export type CampaignDraft = { name: string; packCode: string; route: string[] };
export type CampaignPlan = { name: string; packCode: string; scenarios: string[] };

// Encounter sets are sorted by title and can include shared villain decks, not just scenarios.
const ORDERS = new Map<string, string[]>([
  ['core', ['rhino', 'klaw', 'ultron']],
  ['trors', ['crossbones', 'absorbing_man', 'taskmaster', 'zola', 'red_skull']],
  [
    'gmw',
    ['brotherhood_of_badoon', 'infiltrate_the_museum', 'escape_the_museum', 'nebula', 'ronan'],
  ],
  ['mts', ['ebony_maw', 'tower_defense', 'thanos', 'hela', 'loki']],
  ['sm', ['sandman', 'venom', 'mysterio', 'sinister_six', 'venom_goblin']],
  [
    'mut_gen',
    ['sabretooth', 'project_wideawake', 'master_mold', 'mansion_attack', 'magneto_villain'],
  ],
  ['mojo', ['magog', 'spiral', 'mojo']],
  ['next_evol', ['morlock_siege', 'on_the_run', 'juggernaut', 'mister_sinister', 'stryfe']],
  ['aoa', ['unus', 'four_horsemen', 'apocalypse', 'dark_beast', 'en_sabah_nur']],
  ['aos', ['black_widow_villain', 'batroc', 'm.o.d.o.k.', 'thunderbolts', 'baron_zemo']],
  ['fne', ['bullseye', 'electro', 'hammerhead', 'purple_man', 'typhoid_mary', 'kingpin']],
]);

export function campaignBoxes(sets: EncounterSet[]) {
  const villains = new Set(sets.filter((s) => s.setType === 'villain').map((s) => s.setCode));
  return ALL_PACKS.flatMap(({ code, name }) => {
    const order = ORDERS.get(code);
    return order?.every((id) => villains.has(id)) ? [{ code, name, order }] : [];
  });
}

export function campaignName(value: unknown) {
  if (typeof value !== 'string' || value.includes('\0')) return null;
  const name = value.trim();
  return name.length <= 80 ? name : null;
}

export function campaignPlan(input: unknown, sets: EncounterSet[]): CampaignPlan | string {
  if (!isRecord(input)) return 'Choose a campaign box.';
  const title = campaignName(input.name);
  if (title === null) return 'Use at most 80 characters for the campaign name.';
  const { route } = input;
  if (input.packCode === CUSTOM_CAMPAIGN) {
    const villains = new Set(sets.filter((s) => s.setType === 'villain').map((s) => s.setCode));
    // Progress is tracked by villain code. A retry is a new attempt at the same step.
    if (
      !Array.isArray(route) ||
      !route.length ||
      route.length > villains.size ||
      !route.every((code): code is string => typeof code === 'string' && villains.has(code)) ||
      new Set(route).size !== route.length
    )
      return 'Choose one or more different villains in play order.';
    return {
      name: title || 'Custom campaign',
      packCode: CUSTOM_CAMPAIGN,
      scenarios: [...route],
    };
  }
  const box = campaignBoxes(sets).find((item) => item.code === input.packCode);
  if (!box) return 'Choose an available campaign box.';
  const name = title || box.name;
  if (box.code !== 'fne') return { name, packCode: box.code, scenarios: box.order };
  if (
    !Array.isArray(route) ||
    !route.length ||
    route.length > 5 ||
    new Set(route).size !== route.length ||
    !route.every(
      (code) => typeof code === 'string' && code !== 'kingpin' && box.order.includes(code)
    )
  )
    return 'Choose distinct villains to face before Kingpin.';
  return { name, packCode: box.code, scenarios: [...route, 'kingpin'] };
}

// Invited players see the table name, not the owner's private campaign name.
export function campaignSessionName(villainSetCode: string, sets: EncounterSet[]) {
  const villain = sets.find((s) => s.setType === 'villain' && s.setCode === villainSetCode);
  return `${villain?.setName ?? villainSetCode} session`.slice(0, 80);
}

export function nextScenario(
  scenarios: string[],
  games: { villainSetCode: string; won: boolean }[]
) {
  const cleared = new Set(games.filter((g) => g.won).map((g) => g.villainSetCode));
  return scenarios.find((code) => !cleared.has(code)) ?? null;
}
