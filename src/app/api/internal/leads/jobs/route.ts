import { createInternalLeadHandlers } from '@/lib/leads/http';

export const runtime = 'nodejs';
export const maxDuration = 60;
const handlers = createInternalLeadHandlers({ env: process.env });

export async function GET(request: Request) {
  return handlers.jobs(request);
}

export async function POST(request: Request) {
  return handlers.jobs(request);
}
