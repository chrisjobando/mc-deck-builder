import { rpc } from '@/lib/db';

import type { CampaignSummary } from '@/lib/games';

export function loadCampaigns(ownerId: string) {
  return rpc<CampaignSummary[]>('mc_campaigns', { p_owner: ownerId });
}
