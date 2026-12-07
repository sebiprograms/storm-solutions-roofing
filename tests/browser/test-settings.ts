import type { APIRequestContext } from '@playwright/test';
import type { LeadRecord } from '../../src/lib/leads/types';

export const LEAD_TEST_ADMIN_TOKEN = 'local-browser-test-administration-only-2026';
export const LEAD_TEST_JOBS_TOKEN = 'local-browser-test-delivery-worker-only-2026';

export async function readLead(request: APIRequestContext, leadId: string): Promise<LeadRecord> {
  const response = await request.get(
    `/api/internal/leads/manage?leadId=${encodeURIComponent(leadId)}`,
    {
      headers: { Authorization: `Bearer ${LEAD_TEST_ADMIN_TOKEN}` },
    },
  );
  if (!response.ok()) throw new Error(`Local lead readback failed (${response.status()}).`);
  const result = await response.json();
  if (!result.ok || !result.lead)
    throw new Error('Local lead readback did not return a saved lead.');
  return result.lead as LeadRecord;
}
