import { campaignBoxes } from '@/lib/campaigns';

import type { Campaign, CampaignDraft } from '@/lib/campaigns';
import type { EncounterSet } from '@/lib/lobby';

export default function CampaignFields({
  draft,
  onChange,
  sets,
}: {
  draft: CampaignDraft;
  onChange: (draft: CampaignDraft) => void;
  sets: EncounterSet[];
}) {
  const boxes = campaignBoxes(sets);
  const box = boxes.find((b) => b.code === draft.packCode);
  const { route } = draft;
  const title = (code: string) => sets.find((s) => s.setCode === code)?.setName;
  return (
    <>
      <label className="ob-field">
        <span>Campaign box</span>
        <select
          className="ob-control"
          onChange={(e) => onChange({ ...draft, packCode: e.target.value, route: [] })}
          required
          value={draft.packCode}
        >
          <option value="">Choose a box</option>
          {boxes.map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      {box && (
        <>
          <label className="ob-field">
            <span>Campaign name (optional)</span>
            <input
              className="ob-control"
              maxLength={80}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
              placeholder={box.name}
              value={draft.name}
            />
          </label>
          {box.code === 'fne' ? (
            <fieldset className="min-w-0 space-y-2">
              <legend className="font-semibold">Villain order</legend>
              <p className="text-sm text-muted-foreground">
                Pick villains in play order. Kingpin comes last.
              </p>
              <div className="flex flex-wrap gap-2">
                {box.order
                  .filter((code) => code !== 'kingpin')
                  .map((code) => {
                    const index = route.indexOf(code);
                    return (
                      <button
                        aria-pressed={index >= 0}
                        className="ob-button"
                        data-variant={index < 0 ? 'secondary' : 'primary'}
                        key={code}
                        onClick={() =>
                          onChange({
                            ...draft,
                            route: index < 0 ? [...route, code] : route.filter((c) => c !== code),
                          })
                        }
                        type="button"
                      >
                        {index >= 0 && `${index + 1}. `}
                        {title(code)}
                      </button>
                    );
                  })}
              </div>
              {!!route.length && (
                <p aria-live="polite" className="text-sm">
                  {[...route, 'kingpin'].map(title).join(' → ')}
                </p>
              )}
            </fieldset>
          ) : (
            <p className="text-sm text-muted-foreground">{box.order.map(title).join(' → ')}</p>
          )}
        </>
      )}
    </>
  );
}

export function CampaignSelect({
  campaigns,
  onChange,
  sets,
  value,
  allowNew,
}: {
  allowNew?: boolean;
  campaigns: Campaign[];
  onChange: (id: string) => void;
  sets: EncounterSet[];
  value: string;
}) {
  return (
    <label className="ob-field min-w-0">
      <span>Campaign</span>
      <select className="ob-control" onChange={(e) => onChange(e.target.value)} value={value}>
        <option value="">Standalone game</option>
        {allowNew && <option value="new">New campaign</option>}
        {campaigns
          .filter((c) => c.next)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {sets.find((s) => s.setCode === c.next)?.setName}
            </option>
          ))}
      </select>
    </label>
  );
}

export const EMPTY_CAMPAIGN: CampaignDraft = { name: '', packCode: '', route: [] };
