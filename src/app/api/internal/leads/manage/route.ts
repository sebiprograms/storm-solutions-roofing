import { createInternalLeadHandlers } from '@/lib/leads/http';

export const runtime = 'nodejs';
export const maxDuration = 60;
const handlers = createInternalLeadHandlers({ env: process.env });

export async function GET(request: Request) {
  return handlers.manage(request);
}

export async function PATCH(request: Request) {
  return handlers.manage(request);
}
